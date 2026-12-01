# ADR 0011 · Host-held keys for a fictional rehearsal

An operator may explicitly open the three-credential rehearsal on one machine. The operator initializes the collector with the public archive and the host-held-key declaration. The round stores that declaration alongside its public metadata. The booth displays the disclosure before submission and retains it after closure. An archived Belenios setup authenticates the election keys, but cannot attest where the private keys are held.

The host generates both trustee keys and all synthetic voter credentials in a private directory outside the collector. Its administrator and anyone holding a complete copy of that directory can decrypt individual ciphertexts and use the fictional credentials. The trial enforces one accepted ballot per credential and a three-ballot publication minimum. Real elections require separate key holders and a registrar. The off-host deployment remains available.
