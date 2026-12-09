// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title BlockRights
 * @notice Confidential proof-of-existence registry.
 *
 * A creator hashes a private file locally (SHA-256) and anchors only a
 * *commitment* on-chain:
 *
 *     commitment = sha256(fileHash || salt || owner)
 *
 * - The file and its hash never leave the creator's machine.
 * - The random 32-byte salt hides the file hash (an observer cannot test
 *   guesses against the commitment).
 * - Binding the owner address into the commitment means a copied commitment
 *   is useless to anyone else (front-running resistance).
 *
 * In a dispute, the creator opens the commitment (fileHash + salt). The
 * contract recomputes it and returns the immutable block timestamp, proving
 * the creator already possessed the file at that time. The file content is
 * never disclosed.
 */
contract BlockRights {
    struct Record {
        uint64 timestamp; // block timestamp of anchoring; 0 means "no record"
        bool revealed;    // true after the owner publicly opened the commitment
    }

    // owner => commitment => record. Keyed by owner so nobody can squat
    // someone else's commitment.
    mapping(address => mapping(bytes32 => Record)) private _records;
    mapping(address => bytes32[]) private _ownerCommitments;

    event Anchored(address indexed owner, bytes32 indexed commitment, uint64 timestamp);
    event Revealed(address indexed owner, bytes32 indexed commitment, bytes32 fileHash, bytes32 salt);

    error EmptyCommitment();
    error AlreadyAnchored(bytes32 commitment);
    error RecordNotFound(bytes32 commitment);
    error AlreadyRevealed(bytes32 commitment);

    /// @notice Anchor a commitment. Timestamp = block.timestamp, immutable.
    function anchor(bytes32 commitment) external {
        if (commitment == bytes32(0)) revert EmptyCommitment();
        Record storage r = _records[msg.sender][commitment];
        if (r.timestamp != 0) revert AlreadyAnchored(commitment);

        r.timestamp = uint64(block.timestamp);
        _ownerCommitments[msg.sender].push(commitment);

        emit Anchored(msg.sender, commitment, uint64(block.timestamp));
    }

    /// @notice Helper so clients can compute the commitment identically.
    function computeCommitment(bytes32 fileHash, bytes32 salt, address owner)
        public
        pure
        returns (bytes32)
    {
        return sha256(abi.encodePacked(fileHash, salt, owner));
    }

    /// @notice Read a record by its commitment.
    function getRecord(address owner, bytes32 commitment)
        external
        view
        returns (bool exists, uint64 timestamp, bool revealed)
    {
        Record storage r = _records[owner][commitment];
        return (r.timestamp != 0, r.timestamp, r.revealed);
    }

    /// @notice Dispute check: does `owner` hold a record opened by (fileHash, salt)?
    /// @dev Intended for eth_call (off-chain, no transaction), so the opening is
    ///      not published on-chain.
    function verifyPossession(address owner, bytes32 fileHash, bytes32 salt)
        external
        view
        returns (bool valid, uint64 timestamp)
    {
        Record storage r = _records[owner][computeCommitment(fileHash, salt, owner)];
        return (r.timestamp != 0, r.timestamp);
    }

    /// @notice Optional public notarisation: publishes fileHash + salt (never the file).
    function reveal(bytes32 fileHash, bytes32 salt) external {
        bytes32 c = computeCommitment(fileHash, salt, msg.sender);
        Record storage r = _records[msg.sender][c];
        if (r.timestamp == 0) revert RecordNotFound(c);
        if (r.revealed) revert AlreadyRevealed(c);

        r.revealed = true;
        emit Revealed(msg.sender, c, fileHash, salt);
    }

    function commitmentCount(address owner) external view returns (uint256) {
        return _ownerCommitments[owner].length;
    }

    function commitmentAt(address owner, uint256 index) external view returns (bytes32) {
        return _ownerCommitments[owner][index];
    }
}
