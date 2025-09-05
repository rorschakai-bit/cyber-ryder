# Neon Hack Lab (v1.2.0)

Cyberpunk-themed terminal training sim for shell, Git, and AWS — fully static, no system calls.

## What’s new in 1.2
- Adaptive hints reveal **after >2 failed attempts** (on the 3rd try) for the current mission.
- Extra practice missions included (cp/mv, head/tail, env/export).
- Strict CSP in `index.html`, no external fonts.

## Run
```bash
npm install
npm run dev
```
Open the local URL (usually http://localhost:5173) and type `help`.

## Missions (cheat sheet)
1. Recon: `cd /ops; ls; cat intel.txt`
2. Signal: `mkdir /ops/comms; echo "SOS at dawn" > /ops/comms/msg.txt; grep "SOS" /ops/comms/msg.txt`
3. Git init: `cd /project; git init; git add README.md; git commit -m "init"`
4. Branch: `git checkout -b feature/holo; echo "x" >> README.md; git add README.md; git commit -m "holo"`
5. S3: `aws s3 cp /ops/intel.txt s3://black-ice-logs/intel.txt; aws s3 ls s3://black-ice-logs`
6. EC2: `aws ec2 describe-instances` (region optional)
7. Copy/Move: `cp /ops/intel.txt /ops/comms/intel-copy.txt; mv /ops/comms/intel-copy.txt /ops/intel-moved.txt`
8. Inspect: `head -n 1 /ops/intel.txt; tail -n 1 /ops/intel.txt`
9. Env: `env; export TEAM=alpha; env`

## Security
No `child_process`, no network calls, no AWS SDK; all behavior is simulated in-memory.


## CSP
- **Dev** (current): allows `'unsafe-inline'` styles and `ws:` for Vite HMR.
- **Prod**: you can tighten CSP to `style-src 'self'` and remove `connect-src ws: wss:`.
