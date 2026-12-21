import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

test('client entry loads and contributes the sidebar entry and its main panel', async () => {
  let definition
  globalThis.window = {
    __ModuleLoader__: {
      load(value) {
        definition = value
      },
    },
  }
  try {
    await import(`../client.js?test=${Date.now()}`)
  } finally {
    delete globalThis.window
  }

  assert.equal(definition.id, 'dsh-archived-sessions-plugin')
  const React = {
    createElement() {},
    useState() {},
    useEffect() {},
    useRef() {},
    useCallback() {},
  }
  const plugin = definition.factory((name) => {
    if (name === 'react') return React
    throw new Error(`unexpected require: ${name}`)
  })
  assert.deepEqual(plugin.inject, ['slots', 'locale'])

  const slots = []
  const dictionaries = []
  const ctx = {
    effect(fn) {
      fn()
    },
    locale: {
      register(namespace, dictionary) {
        dictionaries.push([namespace, dictionary])
        return () => {}
      },
      bind() {
        return (key) => key
      },
    },
    slots: {
      inject(name, callback) {
        callback()
      },
      register(options, component) {
        slots.push({ options, component })
        return () => {}
      },
    },
  }
  plugin.apply(ctx)

  assert.equal(dictionaries.length, 1)
  assert.equal(dictionaries[0][0], 'archived-sessions')
  assert.deepEqual(Object.keys(dictionaries[0][1]).sort(), ['en', 'zh'])
  assert.deepEqual(
    Object.keys(dictionaries[0][1].zh).sort(),
    Object.keys(dictionaries[0][1].en).sort(),
  )

  const sidebar = slots.find((slot) => slot.options.name === 'sidebar.panellist')
  const main = slots.find((slot) => slot.options.name === 'main')
  assert.ok(sidebar)
  assert.ok(main)
  assert.equal(sidebar.options.id, 'archived-sessions')
  assert.equal(main.options.key, 'archived-sessions')
  assert.equal(main.options.locale, 'archived-sessions')
})

test('the client entry does not import a Harness client package', async () => {
  const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
  assert.equal(source.includes('@deepseek-ai/dsh-client-ui-primitives'), false)
  assert.equal(source.includes('dangerouslySetInnerHTML'), false)
})
