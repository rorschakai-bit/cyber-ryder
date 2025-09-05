
export const missions = [
  {
    id: 'm1',
    title: 'Recon the /ops node',
    objective: 'Navigate to /ops and read intel.txt using `cd` and `cat`.',
    hint: 'Try: cd /ops; ls; cat intel.txt',
    hints: [
      'Change directory with: cd /ops',
      'List files to confirm: ls',
      'Read the file: cat intel.txt'
    ],
    check(engine) {
      const didCat = engine.history.some(h => /cd\s+\/ops/.test(h)) &&
                     engine.history.some(h => /cat\s+intel\.txt/.test(h))
      return didCat
    }
  },
  {
    id: 'm2',
    title: 'Forge a signal',
    objective: 'Create /ops/comms, write msg.txt, then grep for "SOS".',
    hint: 'mkdir /ops/comms; echo "SOS at dawn" > /ops/comms/msg.txt; grep "SOS" /ops/comms/msg.txt',
    hints: [
      'Make the folder: mkdir /ops/comms',
      'Write the message: echo "SOS at dawn" > /ops/comms/msg.txt',
      'Search inside: grep "SOS" /ops/comms/msg.txt'
    ],
    check(engine) {
      try {
        const txt = engine.fs.read('/ops/comms/msg.txt')
        const hasSOS = /SOS/.test(txt)
        return hasSOS
      } catch { return false }
    }
  },
  {
    id: 'm3',
    title: 'Version the Shadow Project',
    objective: 'In /project, initialize git, add README.md, and commit.',
    hint: 'cd /project; git init; git add README.md; git commit -m "init"',
    hints: [
      'Go to the project: cd /project',
      'Initialize: git init',
      'Stage file: git add README.md',
      'Commit: git commit -m "init"'
    ],
    check(engine) {
      const st = engine.git._state
      if (!st.initialized) return false
      const tip = st.branches[st.HEAD].tip
      return !!tip
    }
  },
  {
    id: 'm4',
    title: 'Branching Reality',
    objective: 'Create and switch to "feature/holo", edit README, commit.',
    hint: 'git checkout -b feature/holo; echo "x" >> README.md; git add README.md; git commit -m "holo"',
    hints: [
      'Create+switch branch: git checkout -b feature/holo',
      'Edit the file: echo "x" >> README.md',
      'Stage & commit: git add README.md; git commit -m "holo"'
    ],
    check(engine) {
      const st = engine.git._state
      if (st.HEAD !== 'feature/holo') return false
      const tip = st.branches['feature/holo']?.tip
      return !!tip && st.commits.length >= 2
    }
  },
  {
    id: 'm5',
    title: 'Exfiltrate to S3',
    objective: 'Upload /ops/intel.txt to s3://black-ice-logs/intel.txt and list the bucket.',
    hint: 'aws s3 cp /ops/intel.txt s3://black-ice-logs/intel.txt; aws s3 ls s3://black-ice-logs',
    hints: [
      'Copy to S3: aws s3 cp /ops/intel.txt s3://black-ice-logs/intel.txt',
      'List objects: aws s3 ls s3://black-ice-logs'
    ],
    check(engine) {
      const val = engine.aws.cat('black-ice-logs', 'intel.txt')
      return !!val
    }
  },
  {
    id: 'm6',
    title: 'Spin up intel',
    objective: 'Run `aws ec2 describe-instances` (region optional).',
    hint: 'aws configure set region us-west-2 (optional); aws ec2 describe-instances',
    hints: [
      'Optional: set region to practice: aws configure set region us-west-2',
      'Describe: aws ec2 describe-instances'
    ],
    check(engine) {
      const did = engine.history.some(h => /aws\s+ec2\s+describe-instances/.test(h))
      return did
    }
  },
  {
    id: 'm7',
    title: 'Shadow Copies',
    objective: 'Copy intel.txt to /ops/comms/intel-copy.txt and then move it to /ops/intel-moved.txt',
    hint: 'cp /ops/intel.txt /ops/comms/intel-copy.txt; mv /ops/comms/intel-copy.txt /ops/intel-moved.txt',
    hints: [
      'Copy: cp /ops/intel.txt /ops/comms/intel-copy.txt',
      'Move: mv /ops/comms/intel-copy.txt /ops/intel-moved.txt',
      'Verify: ls /ops'
    ],
    check(engine) {
      try {
        engine.fs.read('/ops/intel-moved.txt')
        return true
      } catch { return false }
    }
  },
  {
    id: 'm8',
    title: 'Forensics Scroll',
    objective: 'Use head and tail to inspect the first 1 line and last 1 line of /ops/intel.txt',
    hint: 'head -n 1 /ops/intel.txt; tail -n 1 /ops/intel.txt',
    hints: [
      'First line: head -n 1 /ops/intel.txt',
      'Last line: tail -n 1 /ops/intel.txt'
    ],
    check(engine) {
      const didHead = engine.history.some(h => /head\s+-n\s+1\s+\/ops\/intel\.txt/.test(h))
      const didTail = engine.history.some(h => /tail\s+-n\s+1\s+\/ops\/intel\.txt/.test(h))
      return didHead && didTail
    }
  },
  {
    id: 'm9',
    title: 'Signal Variables',
    objective: 'View env, set TEAM=alpha, then view env again.',
    hint: 'env; export TEAM=alpha; env',
    hints: [
      'Show variables: env',
      'Set it: export TEAM=alpha',
      'Verify: env'
    ],
    check(engine) {
      const setVar = engine.history.some(h => /export\s+TEAM=alpha/.test(h))
      const printed = engine.history.filter(h => /^env$/.test(h)).length >= 2
      return setVar && printed
    }
  }
]
