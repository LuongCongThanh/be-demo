// Every deliverable AC needs PASS evidence or an accepted blocker; neither may name an AC the spec does not have.
export function evidenceCoverage({ deliverableAcs, passAcs, realPassAcs = passAcs, acceptedBlockedAcs }) {
  const deliverable = new Set(deliverableAcs);
  const pass = new Set(passAcs);
  const realPass = new Set(realPassAcs);
  const blocked = new Set(acceptedBlockedAcs);
  return {
    missing: [...deliverable].filter(ac => !pass.has(ac) && !blocked.has(ac)),
    // why: a blocker stops the real-API run only; mocked PASS evidence for the same AC is expected beside it.
    staleBlockers: [...blocked].filter(ac => realPass.has(ac)),
    orphanEvidence: [...pass].filter(ac => !deliverable.has(ac)),
    orphanBlockers: [...blocked].filter(ac => !deliverable.has(ac)),
  };
}
