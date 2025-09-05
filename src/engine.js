
// Simple in-memory file system, Git, and AWS trainers
export function createEngine() {
  const engine = {
    env: { USER: 'operative', REGION: 'us-east-1' },
    history: [],
    fs: createFS(),
    git: createGit(),
    aws: createAWS(),
    prompt() { return `operative@neon:${this.fs.pwd()}$`; },
    run(input) {
      this.history.push(input)
      try {
        return dispatch(this, input)
      } catch (e) {
        return `\x1b[31mError:\x1b[0m ${e.message || e}`
      }
    }
  }

  // seed files
  engine.fs.mkdir('/ops')
  engine.fs.write('/ops/intel.txt', `Welcome, operative.
Targets are buried in this file system. Use 'cat' to read, 'cd' to move.
Proceed to /ops and read intel.txt.`)

  engine.fs.mkdir('/project')
  engine.fs.write('/project/README.md', '# Shadow Project\nInitialize git and get to work.')

  engine.aws.ensureBucket('black-ice-logs')
  engine.aws.putObject('black-ice-logs', 'motto.txt', 'All data wants to be free.')

  return engine
}

// ---------------- FS -----------------
function createFS() {
  const root = node('dir', '/')
  const cwd = ['/']

  function node(type, name, content='') {
    return { type, name, content, children: new Map() }
  }
  function pathParts(p) {
    if (!p) return [...cwd]
    if (p.startsWith('/')) return p.split('/').filter(Boolean).map(x=>'/'+x)
    const parts = [...cwd, ...p.split('/').filter(Boolean).map(x=>x==='.'?null:x)].filter(Boolean)
    const resolved = []
    for (const part of parts) {
      const base = part.startsWith('/') ? part : '/'+part
      if (base === '/..') resolved.pop()
      else resolved.push(base)
    }
    return resolved.length?resolved:['/']
  }
  function getNode(parts) {
    if (parts.length===1 && parts[0]==='/') return root
    let cur = root
    for (const part of parts.slice(1)) {
      const name = part.slice(1)
      if (!cur.children.has(name)) return null
      cur = cur.children.get(name)
    }
    return cur
  }
  function ensureDir(parts) {
    let cur = root
    for (const part of parts.slice(1)) {
      const name = part.slice(1)
      if (!cur.children.has(name)) cur.children.set(name, node('dir', name))
      cur = cur.children.get(name)
      if (cur.type!=='dir') throw new Error('Not a directory: ' + name)
    }
    return cur
  }

  return {
    pwd() { return (cwd.length===1 && cwd[0]==='/') ? '/' : cwd.join('').replace('//','/') },
    ls(p='.') {
      const tgt = getNode(pathParts(p))
      if (!tgt) throw new Error('No such file or directory')
      if (tgt.type==='file') return [tgt.name]
      return [...tgt.children.values()].map(n=>n.name + (n.type==='dir'?'/':''))
    },
    cd(p) {
      const parts = pathParts(p)
      const tgt = getNode(parts)
      if (!tgt) throw new Error('No such file or directory')
      if (tgt.type!=='dir') throw new Error('Not a directory')
      cwd.splice(0, cwd.length, ...parts)
      return ''
    },
    read(p) {
      const tgt = getNode(pathParts(p))
      if (!tgt || tgt.type!=='file') throw new Error('No such file')
      return tgt.content
    },
    write(p, data) {
      const parts = pathParts(p)
      const base = parts.pop()
      const dir = ensureDir(parts)
      const name = base.slice(1)
      let f = dir.children.get(name)
      if (!f) { f = node('file', name, ''); dir.children.set(name, f) }
      f.type='file'; f.content = data
    },
    append(p, data) {
      const parts = pathParts(p)
      const base = parts.pop()
      const dir = ensureDir(parts)
      const name = base.slice(1)
      let f = dir.children.get(name)
      if (!f) { f = node('file', name, ''); dir.children.set(name, f) }
      f.type='file'; f.content += data
    },
    mkdir(p) { ensureDir(pathParts(p)); },
    rm(p, recursive=false) {
      const parts = pathParts(p)
      const base = parts.pop()
      const parent = getNode(parts)
      if (!parent) throw new Error('No such file or directory')
      const name = base.slice(1)
      const target = parent.children.get(name)
      if (!target) throw new Error('No such file or directory')
      if (target.type==='dir' && target.children.size && !recursive) throw new Error('Directory not empty (use rm -r)')
      parent.children.delete(name)
    },
    cp(src, dst) {
      const s = getNode(pathParts(src))
      if (!s) throw new Error('No such source')
      if (s.type==='dir') throw new Error('Copy of directories not supported in this sim')
      const data = s.content
      this.write(dst, data)
    },
    mv(src, dst) {
      const data = this.read(src)
      this.write(dst, data)
      this.rm(src, true)
    },
    snapshotDir(p) { // return {path:content} for files
      const start = getNode(pathParts(p))
      if (!start) throw new Error('No such path')
      const acc = {}
      function walk(node, base) {
        if (node.type==='file') {
          acc[base] = node.content
        } else {
          for (const [name, child] of node.children.entries()) {
            const next = base === '/' ? '/' + name : base + '/' + name
            walk(child, next)
          }
        }
      }
      walk(start, (p==='/'?'/':p))
      return acc
    }
  }
}

// ---------------- GIT -----------------
function createGit() {
  const state = {
    repoPath: null,
    branches: { 'main': { tip: null } },
    HEAD: 'main',
    commits: [], // {id, msg, snapshot}
    index: new Set(),
    initialized: false,
  }
  let commitSeq = 0

  return {
    init(path) {
      state.repoPath = path
      state.initialized = true
      return 'Initialized empty Git repository'
    },
    status(fs) {
      if (!state.initialized) return 'Not a git repository. Run `git init`.'
      const tip = state.branches[state.HEAD].tip
      const snap = tip ? state.commits.find(c => c.id===tip).snapshot : {}
      const cur = fs.snapshotDir(state.repoPath)
      const lines = ['On branch ' + state.HEAD, '']
      const changes = []
      for (const p of Object.keys(cur)) {
        if (!(p in snap)) changes.push('?? ' + rel(p))
        else if (snap[p] !== cur[p]) changes.push(' M ' + rel(p))
      }
      for (const p of Object.keys(snap)) {
        if (!(p in cur)) changes.push(' D ' + rel(p))
      }
      if (changes.length===0) lines.push('nothing to commit, working tree clean')
      else lines.push('Changes:', ...changes)
      return lines.join('\\n')

      function rel(p) {
        return p.startsWith(state.repoPath) ? p.slice(state.repoPath.length+1) : p
      }
    },
    add(path) {
      state.index.add(path)
      return ''
    },
    commit(fs, msg) {
      if (!state.initialized) return 'Not a git repository.'
      const snapshot = fs.snapshotDir(state.repoPath)
      const id = 'c' + (++commitSeq).toString().padStart(4,'0')
      state.commits.push({ id, msg, snapshot })
      state.branches[state.HEAD].tip = id
      state.index.clear()
      return `[${state.HEAD} ${id}] ${msg}`
    },
    log() {
      if (!state.initialized) return 'Not a git repository.'
      const lines = []
      let tip = state.branches[state.HEAD].tip
      while (tip) {
        const c = state.commits.find(x=>x.id===tip)
        lines.push(`commit ${c.id}\n    ${c.msg}`)
        const prevIdx = state.commits.indexOf(c) - 1
        tip = prevIdx >= 0 ? state.commits[prevIdx].id : null
      }
      return lines.join('\\n\\n') || 'No commits yet.'
    },
    branch(name) {
      state.branches[name] = { tip: state.branches[state.HEAD].tip || null }
      return `Created branch ${name}`
    },
    checkout(name) {
      if (!state.branches[name]) return `No such branch: ${name}`
      state.HEAD = name
      return `Switched to branch '${name}'`
    },
    _state: state
  }
}

// ---------------- AWS -----------------
function createAWS() {
  const s3 = new Map() // bucket => Map(key => content)
  let region = 'us-east-1'

  function ensureBucket(name) {
    if (!s3.has(name)) s3.set(name, new Map())
  }

  return {
    configure({ region: r }) { region = r; return `Configured region: ${region}` },
    region() { return region },
    ensureBucket,
    putObject(bucket, key, content) { ensureBucket(bucket); s3.get(bucket).set(key, content) },
    listBuckets() { return [...s3.keys()] },
    listObjects(bucket) { return s3.has(bucket) ? [...s3.get(bucket).keys()] : [] },
    cat(bucket, key) { return s3.get(bucket)?.get(key) ?? null },
    _s3: s3
  }
}

// --------------- Dispatch ---------------
function dispatch(engine, input) {
  const trimmed = input.trim()
  if (!trimmed) return ''
  const tokens = tokenize(trimmed)
  const cmd = tokens[0]

  switch (cmd) {
    case 'help': return help()
    case 'clear': return '\\u001bc'
    case 'pwd': return engine.fs.pwd()
    case 'ls': return engine.fs.ls(tokens[1]).join('\\n')
    case 'cd': return engine.fs.cd(tokens[1] || '/') || ''
    case 'cat': return engine.fs.read(tokens[1])
    case 'touch': engine.fs.write(tokens[1], ''); return ''
    case 'mkdir': engine.fs.mkdir(tokens[1]); return ''
    case 'rm': {
      const recursive = tokens.includes('-r')
      const target = tokens.find(t => t !== 'rm' && t !== '-r')
      engine.fs.rm(target, recursive); return ''
    }
    case 'cp': engine.fs.cp(tokens[1], tokens[2]); return ''
    case 'mv': engine.fs.mv(tokens[1], tokens[2]); return ''
    case 'echo': {
      const redir = parseRedirection(trimmed)
      if (redir) {
        if (redir.mode === '>') engine.fs.write(redir.file, redir.text + '\\n')
        else engine.fs.append(redir.file, redir.text + '\\n')
        return ''
      }
      return tokens.slice(1).join(' ')
    }
    case 'head': return head(engine, tokens)
    case 'tail': return tail(engine, tokens)
    case 'grep': return grep(engine, tokens)
    case 'curl': return fakeCurl(tokens[1])
    case 'env': return Object.entries(engine.env).map(([k,v])=>k+'='+v).join('\\n')
    case 'export': {
      const [k,v] = (tokens[1]||'').split('=')
      if (k) engine.env[k] = v
      return ''
    }
    case 'git': return gitCmd(engine, tokens.slice(1))
    case 'aws': return awsCmd(engine, tokens.slice(1))
    default:
      return `Command not found: ${cmd}. Try 'help'.`
  }
}

function help() {
  return [
    'Neon Hack Lab // Commands',
    '',
    'Basics: pwd · ls [path] · cd [path] · cat [file] · touch [file] · mkdir [dir] · rm [-r] [path] · cp [src] [dst] · mv [src] [dst]',
    'I/O: echo "text" > file · echo "text" >> file · head [-n N] file · tail [-n N] file · grep "pat" file',
    'Net: curl [url] (simulated) · env · export KEY=VAL',
    'Git: git init · git status · git add [path] · git commit -m "msg" · git log · git branch [name] · git checkout [name|-b name]',
    'AWS: aws configure set region [rgn] · aws s3 ls [s3://bucket] · aws s3 cp [src] [s3://bucket/key] · aws ec2 describe-instances',
    '',
    'Use the left panel to track missions.',
  ].join('\\n')
}

function tokenize(s) {
  const out = []
  let cur = ''
  let quote = null
  for (let i=0;i<s.length;i++) {
    const ch = s[i]
    if (quote) {
      if (ch === quote) { quote = null; continue }
      cur += ch
    } else {
      if (ch === '"' || ch === "'") { quote = ch; continue }
      if (ch === ' ') { if (cur) { out.push(cur); cur=''} }
      else { cur += ch }
    }
  }
  if (cur) out.push(cur)
  return out
}

function parseRedirection(s) {
  const m = s.match(/^echo\\s+["']?(.+?)["']?\\s*(>>|>)\\s*(.+)$/)
  if (!m) return null
  return { text: m[1], mode: m[2], file: m[3] }
}

function head(engine, tokens) {
  const nIdx = tokens.indexOf('-n')
  let n = 10
  if (nIdx !== -1) n = parseInt(tokens[nIdx+1] || '10', 10)
  const data = engine.fs.read(tokens[tokens.length-1]).split('\\n')
  return data.slice(0,n).join('\\n')
}

function tail(engine, tokens) {
  const nIdx = tokens.indexOf('-n')
  let n = 10
  if (nIdx !== -1) n = parseInt(tokens[nIdx+1] || '10', 10)
  const data = engine.fs.read(tokens[tokens.length-1]).split('\\n')
  return data.slice(-n).join('\\n')
}

function grep(engine, tokens) {
  const pat = tokens[1]
  const file = tokens[2]
  const data = engine.fs.read(file).split('\\n')
  const re = new RegExp(pat.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&'))
  return data.filter(line => re.test(line)).join('\\n')
}

function fakeCurl(url) {
  if (!url) return 'curl: try curl https://neon'
  return `<!doctype html>\\n<html><body><h1>Fetched from ${url}</h1><p>[simulated content]</p></body></html>`
}

// ------------ git --------------
function gitCmd(engine, args) {
  const sub = args[0]
  switch (sub) {
    case 'init': {
      const here = engine.fs.pwd()
      const res = engine.git.init(here)
      return res
    }
    case 'status':
      return engine.git.status(engine.fs)
    case 'add':
      return engine.git.add(args[1] ? resolvePath(engine, args[1]) : '.') || ''
    case 'commit': {
      const msgIdx = args.indexOf('-m')
      const msg = msgIdx !== -1 ? args[msgIdx+1] : '(no message)'
      return engine.git.commit(engine.fs, msg)
    }
    case 'log': return engine.git.log()
    case 'branch': return engine.git.branch(args[1] || 'feature')
    case 'checkout':
      if (args[1] === '-b') return engine.git.branch(args[2]) + '\\n' + engine.git.checkout(args[2])
      return engine.git.checkout(args[1] || 'main')
    default: return 'git: unknown subcommand'
  }
}

function resolvePath(engine, p) {
  if (!p || p === '.') return engine.fs.pwd()
  if (p.startsWith('/')) return p
  const base = engine.fs.pwd()
  return base === '/' ? '/' + p : base + '/' + p
}

// ------------ aws --------------
function awsCmd(engine, args) {
  const sub = args[0]
  if (sub === 'configure' && args[1] === 'set' && args[2] === 'region') {
    const r = args[3] || 'us-east-1'
    engine.aws.configure({ region: r })
    engine.env.REGION = r
    return 'OK'
  }
  if (sub === 's3') {
    const op = args[1]
    if (op === 'ls') {
      const target = args[2]
      if (!target) {
        const buckets = engine.aws.listBuckets()
        return buckets.map(b=>`s3://${b}`).join('\\n') || '(no buckets)'
      } else if (target.startsWith('s3://')) {
        const [, , bucketAndKey] = target.split('/')
        const [bucket] = bucketAndKey.split('/', 1)
        const objs = engine.aws.listObjects(bucket)
        return objs.join('\\n') || '(empty)'
      }
    }
    if (op === 'cp') {
      const src = args[2]
      const dst = args[3]
      if (!dst?.startsWith('s3://')) return 'Only uploading to s3:// is supported in this sim'
      const content = engine.fs.read(resolvePath(engine, src))
      const [, , bucketAndRest] = dst.split('/')
      const [bucket, ...rest] = bucketAndRest.split('/')
      const key = rest.join('/')
      engine.aws.putObject(bucket, key, content)
      return `upload: ${src} -> ${dst}`
    }
  }
  if (sub === 'ec2' && args[1] === 'describe-instances') {
    return JSON.stringify({
      Reservations: [{
        Instances: [{
          InstanceId: 'i-0c0ffee',
          InstanceType: 't3.micro',
          Region: engine.aws.region(),
          State: { Name: 'running' },
          Tags: [{ Key: 'Name', Value: 'training-node-01' }]
        }]
      }]
    }, null, 2)
  }
  return 'aws: unknown command'
}
