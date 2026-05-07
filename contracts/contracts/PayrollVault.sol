// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

interface IERC20Min {
    function transfer(address to, uint256 value) external returns (bool);
    function transferFrom(address from, address to, uint256 value) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

/**
 * @title  ShadowPay PayrollVault
 * @notice Multi-tenant confidential salary-streaming vault built on Zama's FHEVM.
 *
 *  Salary information is the most sensitive data inside any company. Yet the
 *  whole crypto-payroll stack today (Deel, Toku, Liquifi, etc.) is forced to
 *  either use opaque off-chain bookkeeping or leak salaries on a public
 *  blockchain. ShadowPay closes that gap.
 *
 *  Design highlights
 *  -----------------
 *  - **Encrypted salary rate** (`euint64`) — the cents/second rate is stored
 *    on-chain as an FHE ciphertext. Nobody other than the employer and the
 *    employee can decrypt it.
 *  - **Encrypted accrual** — every stream carries an `euint64 accrued`
 *    counter that grows by `rate * elapsed` on each touch, all in encrypted
 *    space. Co-workers, auditors and the public never see balances.
 *  - **Encrypted aggregate spend** — each company has an encrypted
 *    `committedTotal` and `paidTotal`, so even the *size* of payroll is
 *    private until the auditor window opens.
 *  - **Compliance window** — the employer designates an auditor and a
 *    delay (e.g. 90 days). When the delay elapses the auditor — and *only*
 *    the auditor — gains permanent ACL access to that quarter's encrypted
 *    aggregates and per-stream paid totals, satisfying tax reporting
 *    without compromising live payroll privacy.
 *  - **Plain-USDT settlement** — a deliberate, well-documented MVP
 *    trade-off. The numerical *amount* of each individual claim is
 *    revealed via the public-decryption oracle at the moment of claim
 *    (the ZCash transparent-withdraw model). All historic accrual,
 *    compensation philosophy and aggregate stats stay encrypted forever.
 *    A v2 with cUSDT (ERC-7984) end-to-end private settlement is sketched
 *    in `ARCHITECTURE.md`.
 */
contract PayrollVault is ZamaEthereumConfig {
    // ---------------------------------------------------------------------
    // Structs & storage
    // ---------------------------------------------------------------------

    struct Company {
        address owner;          // employer admin
        address auditor;        // tax authority / chief accountant
        uint64  auditDelay;     // seconds before a closed period unlocks
        uint64  periodLength;   // length of an audit period in seconds (e.g. 90 days)
        uint64  genesis;        // contract-time of company creation – anchors periods
        bool    paused;         // emergency pause for new claims
        string  name;           // human-readable display label
        euint64 fundedTotal;    // encrypted total ever funded (lifetime)
        euint64 committedTotal; // encrypted sum of (rate*duration) ever committed
        euint64 paidTotal;      // encrypted lifetime paid out (across all streams)
        uint256 publicFunded;   // plain USDT funded into the vault (for solvency)
        uint256 publicPaid;     // plain USDT paid out (lifetime, for solvency)
    }

    struct Stream {
        uint256 companyId;
        address employee;
        uint64  startTime;
        uint64  endTime;        // 0 = open-ended
        uint64  lastAccrual;    // last block.timestamp the stream was touched
        bool    cancelled;
        euint64 ratePerSecond;  // encrypted USDT-µ (1e-6) / second
        euint64 accrued;        // currently un-claimed encrypted balance
        euint64 paidLifetime;   // encrypted lifetime paid for this stream
    }

    /// `aggregates[companyId][periodId]` is the encrypted total paid in
    /// that period across the whole company. Auditor unlocks the full row.
    mapping(uint256 => mapping(uint64 => euint64)) public periodPaid;

    /// `streamPeriodPaid[streamId][periodId]` is the encrypted per-stream
    /// total paid in that period. Useful for the auditor to issue
    /// individual W-2 / 1099-style statements.
    mapping(uint256 => mapping(uint64 => euint64)) public streamPeriodPaid;

    /// Has this period already been unlocked for the auditor? Idempotent.
    mapping(uint256 => mapping(uint64 => bool)) public periodUnlocked;

    Company[] private _companies;
    Stream[]  private _streams;

    /// One USDT (ERC-20) token used as the funding asset across all companies.
    /// On Sepolia we recommend the public mock at
    /// 0xa7dA08FafDC9097Cc0E7D4f113A61e31d7e8e9b0 (the underlying of cUSDT).
    IERC20Min public immutable usdt;

    // ---------------------------------------------------------------------
    // Events
    // ---------------------------------------------------------------------

    event CompanyCreated(uint256 indexed companyId, address indexed owner, string name);
    event CompanyPaused(uint256 indexed companyId, bool paused);
    event AuditorChanged(uint256 indexed companyId, address indexed auditor, uint64 auditDelay);
    event Funded(uint256 indexed companyId, address indexed from, uint256 publicAmount);
    event StreamCreated(
        uint256 indexed streamId,
        uint256 indexed companyId,
        address indexed employee,
        uint64 startTime,
        uint64 endTime
    );
    event StreamCancelled(uint256 indexed streamId);
    event Claimed(uint256 indexed streamId, address indexed employee, uint256 amount);
    event PeriodUnlocked(uint256 indexed companyId, uint64 indexed periodId, address indexed auditor);

    // ---------------------------------------------------------------------
    // Errors
    // ---------------------------------------------------------------------

    error NotCompanyOwner();
    error NotEmployee();
    error NotAuditor();
    error CompanyPausedErr();
    error InvalidPeriod();
    error PeriodNotElapsed();
    error InvalidStream();
    error InsufficientLiquidity();
    error UnauthorizedHandle();
    error AlreadyUnlocked();

    // ---------------------------------------------------------------------
    // Constructor
    // ---------------------------------------------------------------------

    constructor(IERC20Min _usdt) {
        usdt = _usdt;
    }

    // ---------------------------------------------------------------------
    // Company management
    // ---------------------------------------------------------------------

    /// @notice Spin up a new company tenant. The caller becomes its admin.
    function createCompany(
        string calldata name_,
        address auditor_,
        uint64 auditDelay_,
        uint64 periodLength_
    ) external returns (uint256 companyId) {
        require(periodLength_ > 0, "periodLength=0");
        companyId = _companies.length;
        Company storage c = _companies.push();
        c.owner        = msg.sender;
        c.auditor      = auditor_;
        c.auditDelay   = auditDelay_;
        c.periodLength = periodLength_;
        c.genesis      = uint64(block.timestamp);
        c.name         = name_;
        // Initialise encrypted aggregates as encrypted zero so later math
        // on uninitialised handles never reverts.
        euint64 zero = FHE.asEuint64(0);
        c.fundedTotal    = zero;
        c.committedTotal = zero;
        c.paidTotal      = zero;
        FHE.allowThis(c.fundedTotal);
        FHE.allowThis(c.committedTotal);
        FHE.allowThis(c.paidTotal);
        FHE.allow(c.fundedTotal, msg.sender);
        FHE.allow(c.committedTotal, msg.sender);
        FHE.allow(c.paidTotal, msg.sender);
        emit CompanyCreated(companyId, msg.sender, name_);
    }

    function setAuditor(uint256 companyId, address auditor_, uint64 auditDelay_) external onlyOwner(companyId) {
        Company storage c = _companies[companyId];
        c.auditor    = auditor_;
        c.auditDelay = auditDelay_;
        emit AuditorChanged(companyId, auditor_, auditDelay_);
    }

    function setPaused(uint256 companyId, bool paused_) external onlyOwner(companyId) {
        _companies[companyId].paused = paused_;
        emit CompanyPaused(companyId, paused_);
    }

    /// @notice Fund the company's vault with public USDT. The amount is
    ///         visible (solvency proof), but encrypted aggregate accounting
    ///         tracks how much was contributed by the employer for audit.
    function fund(uint256 companyId, uint256 amount) external {
        Company storage c = _companies[companyId];
        require(c.owner != address(0), "no company");
        require(usdt.transferFrom(msg.sender, address(this), amount), "USDT transferFrom failed");
        c.publicFunded += amount;
        // mirror in encrypted aggregate
        c.fundedTotal = FHE.add(c.fundedTotal, FHE.asEuint64(uint64(amount)));
        FHE.allowThis(c.fundedTotal);
        FHE.allow(c.fundedTotal, c.owner);
        emit Funded(companyId, msg.sender, amount);
    }

    // ---------------------------------------------------------------------
    // Stream management
    // ---------------------------------------------------------------------

    /// @notice Create an encrypted-rate salary stream.
    /// @param companyId           The company that owns this stream.
    /// @param employee            Recipient wallet.
    /// @param encRatePerSecond    External handle of an `euint64` cents/sec rate.
    /// @param inputProof          ZK proof bound to `encRatePerSecond`.
    /// @param startTime           Unix time the stream begins (>= now).
    /// @param endTime             Unix time the stream ends; 0 = open-ended.
    /// @param plainCommitDuration A plaintext upper-bound (seconds) for the
    ///        commitment used for encrypted aggregates only.  Tip: pass the
    ///        same value as `endTime - startTime` (or a contractual cap for
    ///        open streams) so `committedTotal` tracks the obligation.
    function createStream(
        uint256 companyId,
        address employee,
        externalEuint64 encRatePerSecond,
        bytes calldata inputProof,
        uint64 startTime,
        uint64 endTime,
        uint64 plainCommitDuration
    ) external onlyOwner(companyId) returns (uint256 streamId) {
        Company storage c = _companies[companyId];
        require(employee != address(0), "employee=0");
        require(startTime >= block.timestamp, "start in past");
        require(endTime == 0 || endTime > startTime, "endTime<=start");

        euint64 rate = FHE.fromExternal(encRatePerSecond, inputProof);

        streamId = _streams.length;
        Stream storage s = _streams.push();
        s.companyId    = companyId;
        s.employee     = employee;
        s.startTime    = startTime;
        s.endTime      = endTime;
        s.lastAccrual  = startTime;
        s.ratePerSecond = rate;
        s.accrued      = FHE.asEuint64(0);
        s.paidLifetime = FHE.asEuint64(0);

        // ACL: employer + employee + this contract can manipulate / decrypt.
        FHE.allowThis(s.ratePerSecond);
        FHE.allow(s.ratePerSecond, msg.sender);
        FHE.allow(s.ratePerSecond, employee);

        FHE.allowThis(s.accrued);
        FHE.allow(s.accrued, employee);

        FHE.allowThis(s.paidLifetime);
        FHE.allow(s.paidLifetime, msg.sender);
        FHE.allow(s.paidLifetime, employee);

        // Update encrypted committedTotal = committedTotal + rate * duration.
        if (plainCommitDuration > 0) {
            euint64 commitment = FHE.mul(rate, plainCommitDuration);
            c.committedTotal = FHE.add(c.committedTotal, commitment);
            FHE.allowThis(c.committedTotal);
            FHE.allow(c.committedTotal, c.owner);
        }

        emit StreamCreated(streamId, companyId, employee, startTime, endTime);
    }

    /// @notice Stop accruing on a stream. Already-accrued amount stays
    ///         claimable by the employee.
    function cancelStream(uint256 streamId) external {
        Stream storage s = _streams[streamId];
        Company storage c = _companies[s.companyId];
        require(msg.sender == c.owner, "not owner");
        require(!s.cancelled, "already cancelled");
        _accrue(streamId);
        s.cancelled = true;
        s.endTime   = uint64(block.timestamp);
        emit StreamCancelled(streamId);
    }

    // ---------------------------------------------------------------------
    // Accrual & claim
    // ---------------------------------------------------------------------

    /// @dev Push accrual forward to `min(now, endTime)`.
    function _accrue(uint256 streamId) internal {
        Stream storage s = _streams[streamId];
        uint64 cap   = s.endTime == 0 ? uint64(block.timestamp) : (block.timestamp < s.endTime ? uint64(block.timestamp) : s.endTime);
        if (cap <= s.lastAccrual) return;
        uint64 elapsed = cap - s.lastAccrual;
        s.lastAccrual = cap;
        if (elapsed == 0) return;
        // accrued += rate * elapsed (scalar mul = cheap)
        euint64 inc = FHE.mul(s.ratePerSecond, elapsed);
        s.accrued = FHE.add(s.accrued, inc);
        FHE.allowThis(s.accrued);
        FHE.allow(s.accrued, s.employee);
    }

    /// @notice Employee inspects encrypted accrued balance.
    function getEncryptedAccrued(uint256 streamId) external view returns (euint64) {
        return _streams[streamId].accrued;
    }

    function getEncryptedRate(uint256 streamId) external view returns (euint64) {
        return _streams[streamId].ratePerSecond;
    }

    function getStream(uint256 streamId) external view returns (Stream memory) {
        return _streams[streamId];
    }

    function getCompany(uint256 companyId) external view returns (Company memory) {
        return _companies[companyId];
    }

    function streamCount() external view returns (uint256) { return _streams.length; }
    function companyCount() external view returns (uint256) { return _companies.length; }

    /**
     * @notice Employee initiates a claim. Step 1 of the public-decryption
     *         flow: we accrue, mark `accrued` publicly decryptable, and
     *         emit an event so the front-end can run `publicDecrypt` then
     *         submit `finalizeClaim` with the cleartext + KMS proof.
     */
    function requestClaim(uint256 streamId) external returns (bytes32 handle) {
        Stream storage s = _streams[streamId];
        if (msg.sender != s.employee) revert NotEmployee();
        Company storage c = _companies[s.companyId];
        if (c.paused) revert CompanyPausedErr();
        _accrue(streamId);
        FHE.makePubliclyDecryptable(s.accrued);
        handle = FHE.toBytes32(s.accrued);
    }

    /**
     * @notice Step 2: employee resubmits the cleartext + proof obtained
     *         from the off-chain Zama relayer. The contract verifies the
     *         signatures, transfers plain USDT to the employee, decrements
     *         encrypted `accrued` by the same amount, and bumps encrypted
     *         aggregates so the auditor can later audit per period.
     */
    function finalizeClaim(
        uint256 streamId,
        uint64 cleartextAmount,
        bytes calldata decryptionProof
    ) external {
        Stream storage s = _streams[streamId];
        if (msg.sender != s.employee) revert NotEmployee();

        // Verify the cleartext is the authentic decryption of `s.accrued`.
        bytes32[] memory handles = new bytes32[](1);
        handles[0] = FHE.toBytes32(s.accrued);
        FHE.checkSignatures(handles, abi.encode(cleartextAmount), decryptionProof);

        if (cleartextAmount == 0) {
            // nothing to do
            return;
        }
        Company storage c = _companies[s.companyId];
        if (c.publicFunded - c.publicPaid < cleartextAmount) revert InsufficientLiquidity();

        // Encrypted bookkeeping: subtract paid amount from accrued,
        // add to lifetime paid + period totals.
        euint64 encPaid = FHE.asEuint64(cleartextAmount);
        s.accrued      = FHE.sub(s.accrued, encPaid);
        s.paidLifetime = FHE.add(s.paidLifetime, encPaid);
        c.paidTotal    = FHE.add(c.paidTotal, encPaid);
        FHE.allowThis(s.accrued);
        FHE.allow(s.accrued, s.employee);
        FHE.allowThis(s.paidLifetime);
        FHE.allow(s.paidLifetime, s.employee);
        FHE.allow(s.paidLifetime, c.owner);
        FHE.allowThis(c.paidTotal);
        FHE.allow(c.paidTotal, c.owner);

        // Period bucket: which audit period does *now* fall into?
        uint64 periodId = _currentPeriodId(s.companyId);
        // company-wide period total
        euint64 prev = periodPaid[s.companyId][periodId];
        if (!FHE.isInitialized(prev)) {
            prev = FHE.asEuint64(0);
        }
        euint64 next = FHE.add(prev, encPaid);
        periodPaid[s.companyId][periodId] = next;
        FHE.allowThis(next);
        FHE.allow(next, c.owner);

        // per-stream period total (so auditor can issue individual reports)
        euint64 sPrev = streamPeriodPaid[streamId][periodId];
        if (!FHE.isInitialized(sPrev)) {
            sPrev = FHE.asEuint64(0);
        }
        euint64 sNext = FHE.add(sPrev, encPaid);
        streamPeriodPaid[streamId][periodId] = sNext;
        FHE.allowThis(sNext);
        FHE.allow(sNext, c.owner);
        FHE.allow(sNext, s.employee);

        // Settlement
        c.publicPaid += cleartextAmount;
        require(usdt.transfer(s.employee, cleartextAmount), "USDT transfer failed");
        emit Claimed(streamId, s.employee, cleartextAmount);
    }

    // ---------------------------------------------------------------------
    // Auditor / compliance window
    // ---------------------------------------------------------------------

    /**
     * @notice After `auditDelay` has elapsed past the end of `periodId`,
     *         the auditor can call this to gain permanent decrypt access
     *         to the period's encrypted aggregates and to the per-stream
     *         per-period totals for any stream they specify.
     *
     *  @param streamIds  Streams the auditor wants per-employee statements
     *                    for (can be empty to only unlock company-wide).
     */
    function unlockForAudit(uint256 companyId, uint64 periodId, uint256[] calldata streamIds) external {
        Company storage c = _companies[companyId];
        if (msg.sender != c.auditor) revert NotAuditor();
        if (periodId >= _currentPeriodId(companyId)) revert InvalidPeriod();
        // period ended at: genesis + (periodId+1)*periodLength
        uint256 periodEnd = uint256(c.genesis) + (uint256(periodId) + 1) * uint256(c.periodLength);
        if (block.timestamp < periodEnd + uint256(c.auditDelay)) revert PeriodNotElapsed();
        if (periodUnlocked[companyId][periodId]) revert AlreadyUnlocked();
        periodUnlocked[companyId][periodId] = true;

        euint64 totalEnc = periodPaid[companyId][periodId];
        if (FHE.isInitialized(totalEnc)) {
            FHE.allow(totalEnc, c.auditor);
        }
        for (uint256 i = 0; i < streamIds.length; i++) {
            uint256 sid = streamIds[i];
            if (_streams[sid].companyId != companyId) revert InvalidStream();
            euint64 sEnc = streamPeriodPaid[sid][periodId];
            if (FHE.isInitialized(sEnc)) {
                FHE.allow(sEnc, c.auditor);
            }
        }
        emit PeriodUnlocked(companyId, periodId, c.auditor);
    }

    /// @notice Helper for the front-end to know which period a timestamp falls in.
    function periodIdAt(uint256 companyId, uint64 ts) external view returns (uint64) {
        Company storage c = _companies[companyId];
        if (ts < c.genesis) return 0;
        return uint64((uint256(ts - c.genesis)) / uint256(c.periodLength));
    }

    function periodWindow(uint256 companyId, uint64 periodId)
        external
        view
        returns (uint64 start, uint64 end, uint64 unlocksAt)
    {
        Company storage c = _companies[companyId];
        start = c.genesis + periodId * c.periodLength;
        end   = start + c.periodLength;
        unlocksAt = end + c.auditDelay;
    }

    function _currentPeriodId(uint256 companyId) internal view returns (uint64) {
        Company storage c = _companies[companyId];
        if (block.timestamp <= c.genesis) return 0;
        return uint64((block.timestamp - uint256(c.genesis)) / uint256(c.periodLength));
    }

    // ---------------------------------------------------------------------
    // Modifiers
    // ---------------------------------------------------------------------

    modifier onlyOwner(uint256 companyId) {
        if (msg.sender != _companies[companyId].owner) revert NotCompanyOwner();
        _;
    }
}
