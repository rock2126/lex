const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const React = require('react')

const ROOT = path.resolve(__dirname, '..')

function loadTsModule(relPath, mocks = {}) {
  const fullPath = path.join(ROOT, relPath)
  const source = fs.readFileSync(fullPath, 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true
    }
  })
  const mod = { exports: {} }
  const customRequire = (id) => {
    if (Object.prototype.hasOwnProperty.call(mocks, id)) {
      return mocks[id]
    }
    if (id.startsWith('@/') || id.startsWith('.')) {
      return {}
    }
    return require(id)
  }
  new Function('exports', 'module', 'require', outputText)(mod.exports, mod, customRequire)
  return mod.exports
}

function createHarness() {
  const states = []
  let cursor = 0
  const effects = []
  const prevDeps = []
  let effectCursor = 0

  const reactMock = {
    ...React,
    useState(initial) {
      const idx = cursor++
      if (!(idx in states)) {
        states[idx] = typeof initial === 'function' ? initial() : initial
      }
      const setState = (next) => {
        states[idx] = typeof next === 'function' ? next(states[idx]) : next
      }
      return [states[idx], setState]
    },
    useEffect(fn, deps) {
      const idx = effectCursor++
      const old = prevDeps[idx]
      const changed = !old || !deps || deps.length !== old.length || deps.some((v, i) => !Object.is(v, old[i]))
      if (changed) {
        prevDeps[idx] = deps
        effects.push(fn)
      }
    },
    useImperativeHandle(ref, create) {
      if (ref && typeof ref === 'object') {
        ref.current = create()
      }
    },
    forwardRef(component) {
      const wrapped = (props) => component(props, props?.ref)
      return wrapped
    }
  }

  return {
    reactMock,
    render(fn) {
      cursor = 0
      effectCursor = 0
      effects.length = 0
      return fn()
    },
    flushEffects() {
      const pending = effects.splice(0, effects.length)
      for (const fn of pending) {
        fn()
      }
    }
  }
}

function collectElements(node, acc = []) {
  if (!node || typeof node !== 'object') {
    return acc
  }
  if (Array.isArray(node)) {
    for (const child of node) {
      collectElements(child, acc)
    }
    return acc
  }
  acc.push(node)
  if (node.props) {
    if (typeof node.props.renderTitle === 'function') {
      collectElements(node.props.renderTitle(), acc)
    }
    collectElements(node.props.children, acc)
  }
  return acc
}

function getText(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(getText).join('')
  if (typeof node === 'object' && node.props) {
    if (node.type && node.type.displayName === 'FormattedMessage') {
      return node.props.id + (node.props.values ? JSON.stringify(node.props.values) : '')
    }
    return getText(node.props.children)
  }
  return ''
}

function formatMsg({ id }, values) {
  return values ? `${id}:${JSON.stringify(values)}` : id
}

function createAntdStubs() {
  const mk = (name) => {
    const Comp = (props) => React.createElement(name, props, props.children)
    Comp.displayName = name
    return Comp
  }
  const Form = mk('Form')
  Form.useForm = () => {
    const store = {}
    return [
      {
        setFieldValue: (k, v) => {
          store[k] = v
        },
        getFieldValue: (k) => store[k],
        __store: store
      }
    ]
  }
  return {
    Form,
    Input: mk('Input'),
    Popconfirm: mk('Popconfirm'),
    Spin: mk('Spin'),
    Tag: mk('Tag')
  }
}

function createFormattedMessage() {
  const FormattedMessage = (props) => React.createElement('FormattedMessage', props)
  FormattedMessage.displayName = 'FormattedMessage'
  return FormattedMessage
}

test('manager service encodes multi-authenticator endpoints and preserves isBind', async () => {
  const requests = []
  const service = loadTsModule('src/services/api/crm/manager/index.ts', {
    '@/utils/request': {
      request: async (url, opts) => {
        requests.push({ url, opts })
        return { success: true, data: true }
      }
    }
  })

  await service.getGoogleAuthList({ userId: '90071992547409931' })
  await service.createGoogleScret({ userId: '90071992547409931', label: '  Backup Phone  ' })
  await service.createGoogleScret({ userId: '90071992547409931', label: '   ' })
  await service.verifyGoogleScret({ userId: '90071992547409931', googleCode: '123456', secret: 'SEC', label: 'Alice' })
  await service.resetMchGoogle({ userId: '90071992547409931', authenticatorId: 'dev-1', googleCode: '654321' })
  await service.resetMchGoogle({ userId: '90071992547409931' })
  await service.isBindGoogleAuthCode({ userId: '90071992547409931' })

  assert.deepEqual(requests, [
    {
      url: '/api/trade-crm/crmApi/manager/googleAuthList',
      opts: { method: 'GET', params: { userId: '90071992547409931' } }
    },
    {
      url: '/api/trade-crm/crmApi/manager/createGoogleScret',
      opts: { method: 'POST', params: { userId: '90071992547409931', label: 'Backup Phone' } }
    },
    {
      url: '/api/trade-crm/crmApi/manager/createGoogleScret',
      opts: { method: 'POST', params: { userId: '90071992547409931' } }
    },
    {
      url: '/api/trade-crm/crmApi/manager/verifyGoogleScret',
      opts: { method: 'POST', data: { userId: '90071992547409931', googleCode: '123456', secret: 'SEC', label: 'Alice' } }
    },
    {
      url: '/api/trade-crm/crmApi/manager/resetMchGoogle',
      opts: { method: 'POST', data: { userId: '90071992547409931', authenticatorId: 'dev-1', googleCode: '654321' } }
    },
    {
      url: '/api/trade-crm/crmApi/manager/resetMchGoogle',
      opts: { method: 'POST', data: { userId: '90071992547409931' } }
    },
    {
      url: '/api/trade-crm/crmApi/manager/isBind',
      opts: { method: 'GET', skipErrorHandler: true, params: { userId: '90071992547409931' } }
    }
  ])
})

test('useAuthenticator manages multi-device lifecycle, validation, and login isBind fallback', async () => {
  const calls = []
  let serverDevices = []
  let listShouldFail = false
  let isBindResult = false

  const harness = createHarness()
  const { default: useAuthenticator } = loadTsModule('src/hooks/useAuthenticator.tsx', {
    react: harness.reactMock,
    '@umijs/max': {
      useIntl: () => ({ formatMessage: formatMsg }),
      useModel: () => ({ initialState: { currentUser: { user_id: 'u-self' } } })
    },
    '@/utils/message': { message: { info: () => {} } },
    '@/services/api/crm/manager': {
      getGoogleAuthList: async (params) => {
        calls.push(['list', params])
        if (listShouldFail) return { success: false }
        return { success: true, data: serverDevices.slice() }
      },
      isBindGoogleAuthCode: async (params) => {
        calls.push(['isBind', params])
        return { success: true, data: isBindResult }
      },
      createGoogleScret: async (params) => {
        calls.push(['create', params])
        return { success: true, data: { secret: 'NEWSECRET', qrCode: 'otpauth://totp/NEW', boundCount: serverDevices.length } }
      },
      verifyGoogleScret: async (body) => {
        calls.push(['verify', body])
        serverDevices.push({ id: `d-${serverDevices.length + 1}`, label: body.label || 'Default', createTime: '2026-12-29 10:00:00' })
        return { success: true, data: true }
      },
      resetMchGoogle: async (body) => {
        calls.push(['reset', body])
        if (body.authenticatorId) {
          serverDevices = serverDevices.filter((d) => d.id !== body.authenticatorId)
        } else {
          serverDevices = []
        }
        return { success: true, data: true }
      }
    }
  })

  let hook = harness.render(() => useAuthenticator({ requireUnbindCode: true }))
  await hook.onCheckUserAuth()
  hook = harness.render(() => useAuthenticator({ requireUnbindCode: true }))
  assert.equal(hook.isBindGoogleAuth, false)
  assert.deepEqual(hook.devices, [])
  assert.equal(hook.scretInfo.secret, 'NEWSECRET')
  assert.deepEqual(calls.map((c) => c[0]), ['list', 'create'])

  calls.length = 0
  assert.equal(await hook.onVerifyGoogleScret('12345', 'Phone A'), false)
  assert.equal(await hook.onVerifyGoogleScret('12345x', 'Phone A'), false)
  assert.deepEqual(calls, [])

  assert.equal(await hook.onVerifyGoogleScret('123456', '  Phone A  '), true)
  hook = harness.render(() => useAuthenticator({ requireUnbindCode: true }))
  assert.equal(hook.isBindGoogleAuth, true)
  assert.equal(hook.devices.length, 1)
  assert.equal(hook.scretInfo.secret, undefined)
  assert.deepEqual(calls[0], ['verify', { googleCode: '123456', secret: 'NEWSECRET', userId: 'u-self', label: 'Phone A' }])
  assert.equal(calls[1][0], 'list')

  calls.length = 0
  await hook.onRefreshScret()
  hook = harness.render(() => useAuthenticator({ requireUnbindCode: true }))
  assert.equal(await hook.onVerifyGoogleScret('654321', '   '), true)
  hook = harness.render(() => useAuthenticator({ requireUnbindCode: true }))
  assert.equal(hook.devices.length, 2)
  assert.equal('label' in calls[1][1], false)

  calls.length = 0
  assert.equal(await hook.onReset('', 'd-1'), false)
  assert.equal(await hook.onReset('abcdef', 'd-1'), false)
  assert.deepEqual(calls, [])

  assert.equal(await hook.onReset('111222', 'd-1'), true)
  hook = harness.render(() => useAuthenticator({ requireUnbindCode: true }))
  assert.equal(hook.devices.length, 1)
  assert.equal(hook.isBindGoogleAuth, true)
  assert.deepEqual(calls, [
    ['reset', { userId: 'u-self', authenticatorId: 'd-1', googleCode: '111222' }],
    ['list', { userId: 'u-self' }]
  ])

  calls.length = 0
  assert.equal(await hook.onReset('333444', 'd-2'), true)
  hook = harness.render(() => useAuthenticator({ requireUnbindCode: true }))
  assert.equal(hook.devices.length, 0)
  assert.equal(hook.isBindGoogleAuth, false)
  assert.equal(hook.scretInfo.secret, 'NEWSECRET')
  assert.deepEqual(calls.map((c) => c[0]), ['reset', 'list', 'create'])

  calls.length = 0
  isBindResult = true
  assert.equal(await hook.onQueryIsBindGoogleAuth('login-user'), true)
  assert.deepEqual(calls, [['isBind', { userId: 'login-user' }]])

  calls.length = 0
  listShouldFail = true
  isBindResult = true
  await hook.onCheckUserAuth()
  hook = harness.render(() => useAuthenticator({ requireUnbindCode: true }))
  assert.equal(hook.isBindGoogleAuth, true)
  assert.deepEqual(hook.devices, [])
  assert.deepEqual(calls.map((c) => c[0]), ['list', 'isBind'])

  const adminHarness = createHarness()
  const adminCalls = []
  const { default: useAdminAuth } = loadTsModule('src/hooks/useAuthenticator.tsx', {
    react: adminHarness.reactMock,
    '@umijs/max': {
      useIntl: () => ({ formatMessage: formatMsg }),
      useModel: () => ({ initialState: { currentUser: { user_id: 'admin-1' } } })
    },
    '@/utils/message': { message: { info: () => {} } },
    '@/services/api/crm/manager': {
      getGoogleAuthList: async () => ({ success: true, data: [{ id: 'x-1', label: 'Staff phone' }] }),
      isBindGoogleAuthCode: async () => ({ success: true, data: true }),
      createGoogleScret: async () => ({ success: true, data: { secret: 'S' } }),
      verifyGoogleScret: async () => ({ success: true, data: true }),
      resetMchGoogle: async (body) => {
        adminCalls.push(body)
        return { success: true, data: true }
      }
    }
  })
  const adminHook = adminHarness.render(() => useAdminAuth({ userId: 'target-9', requireUnbindCode: false }))
  assert.equal(await adminHook.onReset(undefined, 'x-1'), true)
  assert.deepEqual(adminCalls, [{ userId: 'target-9', authenticatorId: 'x-1' }])
})

test('GoogleAuthModal renders bound list, add flow, self-unbind code flow, and unavailable fallback', async () => {
  const harness = createHarness()
  const calls = []
  let authState = {
    devices: [
      { id: 'd1', label: 'Alice phone', createTime: '2026-12-01 09:00', lastUsedTime: '2026-12-28 12:30' },
      { id: 'd2', label: 'Backup key', createTime: '2026-12-05 14:20' }
    ],
    scretInfo: { secret: 'BASE32SECRET', qrCode: 'otpauth://totp/CRM' },
    isBindGoogleAuth: true,
    loading: false,
    submitting: false,
    error: false,
    setError: () => {},
    onCheckUserAuth: () => calls.push(['check']),
    onRefreshScret: (label) => calls.push(['refresh', label]),
    onVerifyGoogleScret: async (code, label) => {
      calls.push(['verify', code, label])
      return true
    },
    onReset: async (code, id) => {
      calls.push(['reset', code, id])
      return true
    }
  }

  const ButtonStub = (props) => React.createElement('Button', props, props.children)
  const CodeInputStub = (props) => React.createElement('CodeInput', props)
  const ModalStub = (props) => React.createElement('Modal', props, props.children)
  const QRCodeCanvasStub = (props) => React.createElement('QRCodeCanvas', props)

  const { default: GoogleAuthModal } = loadTsModule('src/components/Admin/RightContent/GoogleAuthModal.tsx', {
    react: harness.reactMock,
    '@umijs/max': {
      FormattedMessage: createFormattedMessage(),
      useIntl: () => ({ formatMessage: formatMsg }),
      useModel: () => ({ initialState: { currentUser: { user_id: 'u1' } } })
    },
    antd: createAntdStubs(),
    'qrcode.react': { QRCodeCanvas: QRCodeCanvasStub },
    '@/components/Admin/Modal': ModalStub,
    '@/components/Base/Button': ButtonStub,
    '@/components/Base/CodeInput': CodeInputStub,
    '@/hooks/useAuthenticator': () => authState,
    '@/utils': { copyContent: () => {} }
  })

  let tree = harness.render(() => GoogleAuthModal({ open: true, onClose: () => {} }))
  let els = collectElements(tree)
  let text = getText(tree) + getText(els.find((e) => e.type === ModalStub).props.renderTitle())
  assert.match(text, /mt\.googleAuth\.boundCount:\{"count":2\}/)
  assert.match(text, /Alice phone/)
  assert.match(text, /Backup key/)
  assert.match(text, /2026-12-28 12:30/)
  assert.equal((text.match(/mt\.googleAuth\.lastUsedTime/g) || []).length, 1)

  const addBtn = els.find((e) => e.type === ButtonStub && getText(e).includes('mt.googleAuth.addDevice'))
  addBtn.props.onClick()
  assert.deepEqual(calls, [['refresh', undefined]])

  tree = harness.render(() => GoogleAuthModal({ open: true, onClose: () => {} }))
  els = collectElements(tree)
  assert.ok(els.some((e) => e.type === QRCodeCanvasStub))
  assert.ok(els.some((e) => e.props?.id === 'mt.googleAuth.backToList'))

  const labelInput = els.find((e) => e.type?.displayName === 'Input')
  labelInput.props.onChange({ target: { value: 'Ops phone' } })
  let codeInput = els.find((e) => e.type === CodeInputStub)
  codeInput.props.onChange('123456')

  tree = harness.render(() => GoogleAuthModal({ open: true, onClose: () => {} }))
  els = collectElements(tree)
  const bindBtn = els.find((e) => e.type === ButtonStub && getText(e).includes('mt.bangdinggugeyanzhengma'))
  assert.equal(bindBtn.props.disabled, false)
  await bindBtn.props.onClick()
  assert.deepEqual(calls[1], ['verify', '123456', 'Ops phone'])

  tree = harness.render(() => GoogleAuthModal({ open: true, onClose: () => {} }))
  els = collectElements(tree)
  const unbindButtons = els.filter((e) => e.type === ButtonStub && getText(e).includes('mt.googleAuth.unbind') && !getText(e).includes('unbindAll'))
  assert.equal(unbindButtons.length, 2)
  unbindButtons[0].props.onClick()

  tree = harness.render(() => GoogleAuthModal({ open: true, onClose: () => {} }))
  els = collectElements(tree)
  assert.match(getText(tree), /mt\.googleAuth\.confirmUnbindTitle:\{"label":"Alice phone"\}/)
  let confirmBtn = els.find((e) => e.type === ButtonStub && getText(e).includes('mt.googleAuth.confirmUnbindAction'))
  assert.equal(confirmBtn.props.disabled, true)

  codeInput = els.find((e) => e.type === CodeInputStub)
  codeInput.props.onChange('654321')
  tree = harness.render(() => GoogleAuthModal({ open: true, onClose: () => {} }))
  els = collectElements(tree)
  confirmBtn = els.find((e) => e.type === ButtonStub && getText(e).includes('mt.googleAuth.confirmUnbindAction'))
  assert.equal(confirmBtn.props.disabled, false)
  await confirmBtn.props.onClick()
  assert.deepEqual(calls[2], ['reset', '654321', 'd1'])

  authState = { ...authState, devices: [], isBindGoogleAuth: true }
  tree = harness.render(() => GoogleAuthModal({ open: true, onClose: () => {} }))
  els = collectElements(tree)
  assert.match(getText(tree), /mt\.googleAuth\.listUnavailable/)
  assert.equal(els.some((e) => e.type === QRCodeCanvasStub), false)

  authState = { ...authState, devices: [], isBindGoogleAuth: false }
  tree = harness.render(() => GoogleAuthModal({ open: true, onClose: () => {} }))
  els = collectElements(tree)
  assert.ok(els.some((e) => e.type === QRCodeCanvasStub))
  assert.equal(els.some((e) => e.props?.id === 'mt.googleAuth.backToList'), false)
})

test('SystemUser Auth tab supports direct admin unbind for others and code-required unbind for self', async () => {
  const renderAuthTab = (currentUserId, targetUserId) => {
    const harness = createHarness()
    const calls = []
    const antd = createAntdStubs()
    const ButtonStub = (props) => React.createElement('Button', props, props.children)
    const CodeInputStub = (props) => React.createElement('CodeInput', props)

    const { default: AuthTab } = loadTsModule('src/pages/admin/systemUser/comp/form/Auth/index.tsx', {
      react: harness.reactMock,
      '@umijs/max': {
        FormattedMessage: createFormattedMessage(),
        useIntl: () => ({ formatMessage: formatMsg }),
        useModel: () => ({ initialState: { currentUser: { user_id: currentUserId } } })
      },
      antd,
      'qrcode.react': { QRCodeCanvas: (props) => React.createElement('QRCodeCanvas', props) },
      '@/components/Base/Button': ButtonStub,
      '@/components/Base/CodeInput': CodeInputStub,
      '@/hooks/useAuthenticator': (opts) => {
        calls.push(['hookOpts', opts.requireUnbindCode])
        return {
          devices: [
            { id: 'u-d1', label: 'Primary phone', createTime: '2026-12-01 10:00' },
            { id: 'u-d2', label: 'Backup tablet', createTime: '2026-12-02 10:00' }
          ],
          scretInfo: { secret: 'ADMINSEC', qrCode: 'otpauth://totp/ADMIN' },
          isBindGoogleAuth: true,
          loading: false,
          submitting: false,
          error: false,
          setError: () => {},
          onCheckUserAuth: () => {},
          onRefreshScret: () => {},
          onVerifyGoogleScret: async () => true,
          onReset: async (code, id) => {
            calls.push(['reset', code, id])
            return true
          }
        }
      },
      '@/utils': { copyContent: () => {} }
    })

    const render = () => harness.render(() => AuthTab({ initialValues: { id: 1, userId: targetUserId } }))
    return { render, calls, antd, ButtonStub, CodeInputStub }
  }

  const other = renderAuthTab('admin-1', 'staff-2')
  let tree = other.render()
  let els = collectElements(tree)
  assert.equal(other.calls[0][1], false)
  const popconfirms = els.filter((e) => e.type === other.antd.Popconfirm)
  assert.equal(popconfirms.length, 3)
  await popconfirms[0].props.onConfirm()
  await popconfirms[2].props.onConfirm()
  assert.deepEqual(other.calls.filter((c) => c[0] === 'reset'), [
    ['reset', undefined, 'u-d1'],
    ['reset', undefined, undefined]
  ])

  const self = renderAuthTab('staff-2', 'staff-2')
  tree = self.render()
  els = collectElements(tree)
  assert.equal(self.calls[0][1], true)
  assert.equal(els.filter((e) => e.type === self.antd.Popconfirm).length, 0)
  const selfUnbindBtn = els.find((e) => e.type === self.ButtonStub && getText(e).includes('mt.googleAuth.unbind') && !getText(e).includes('unbindAll'))
  selfUnbindBtn.props.onClick()

  tree = self.render()
  els = collectElements(tree)
  const codeInput = els.find((e) => e.type === self.CodeInputStub)
  assert.ok(codeInput)
  codeInput.props.onChange('987654')
  tree = self.render()
  els = collectElements(tree)
  const confirmBtn = els.find((e) => e.type === self.ButtonStub && getText(e).includes('mt.googleAuth.confirmUnbindAction'))
  await confirmBtn.props.onClick()
  assert.deepEqual(self.calls.filter((c) => c[0] === 'reset'), [['reset', '987654', 'u-d1']])
})

test('all mt.googleAuth.* locale keys exist across zh-CN, zh-TW, and en-US', () => {
  const modalSrc = fs.readFileSync(path.join(ROOT, 'src/components/Admin/RightContent/GoogleAuthModal.tsx'), 'utf8')
  const authSrc = fs.readFileSync(path.join(ROOT, 'src/pages/admin/systemUser/comp/form/Auth/index.tsx'), 'utf8')
  const usedKeys = new Set([...(modalSrc + authSrc).matchAll(/mt\.googleAuth\.[a-zA-Z0-9]+/g)].map((m) => m[0]))
  assert.ok(usedKeys.size >= 10)

  for (const locale of ['zh-CN', 'zh-TW', 'en-US']) {
    const content = fs.readFileSync(path.join(ROOT, `src/locales/${locale}/mt.ts`), 'utf8')
    for (const key of usedKeys) {
      assert.match(content, new RegExp(`'${key.replace(/\./g, '\\.')}':\\s*'[^']+'`), `Missing ${key} in ${locale}`)
    }
  }
})
