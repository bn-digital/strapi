'use strict'
const assert = require('node:assert/strict')
const { describe, it } = require('node:test')
const { customField, getUuidAttributes, fillUuidAttributes, fillUuidAttributesDeep } = require('../server/utils/uuid')

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const existing = '11111111-1111-4111-8111-111111111111'

const models = {
  article: {
    attributes: {
      title: { type: 'string' },
      slug: { type: 'uid' },
      uuid: { type: 'uid', customField },
      main: { type: 'component', component: 'part' },
      parts: { type: 'component', repeatable: true, component: 'part' },
      zone: { type: 'dynamiczone', components: ['part', 'text'] },
    },
  },
  part: { attributes: { label: { type: 'string' }, uuid: { type: 'uid', customField } } },
  text: { attributes: { body: { type: 'string' } } },
}
const getModel = uid => models[uid]

describe('getUuidAttributes', () => {
  it('matches the custom field registered by the plugin', () => {
    assert.equal(customField, 'plugin::field-uuid.uuid')
  })

  it('returns only the attributes backed by the UUID custom field', () => {
    assert.deepEqual(getUuidAttributes(models.article), ['uuid'])
    assert.deepEqual(getUuidAttributes(models.text), [])
  })

  it('tolerates models without attributes', () => {
    assert.deepEqual(getUuidAttributes(undefined), [])
    assert.deepEqual(getUuidAttributes({}), [])
  })
})

describe('fillUuidAttributes', () => {
  it('generates a UUID v4 when the value is missing, null or empty', () => {
    for (const data of [{ title: 'a' }, { uuid: undefined }, { uuid: null }, { uuid: '' }]) {
      assert.match(fillUuidAttributes(models.article, data).uuid, UUID_V4)
    }
  })

  it('generates a different value for every entry', () => {
    assert.notEqual(fillUuidAttributes(models.article, {}).uuid, fillUuidAttributes(models.article, {}).uuid)
  })

  it('keeps a value that is already set', () => {
    assert.equal(fillUuidAttributes(models.article, { uuid: existing }).uuid, existing)
  })

  it('does not touch other attributes', () => {
    assert.deepEqual(fillUuidAttributes(models.text, { body: 'a' }), { body: 'a' })
    assert.deepEqual(Object.keys(fillUuidAttributes(models.article, { title: 'a' })).sort(), ['title', 'uuid'])
  })

  it('ignores data that is not an object', () => {
    assert.equal(fillUuidAttributes(models.article, undefined), undefined)
    assert.equal(fillUuidAttributes(models.article, null), null)
    assert.deepEqual(fillUuidAttributes(models.article, []), [])
  })
})

describe('fillUuidAttributesDeep', () => {
  it('fills the entry, its components and its dynamic zones', () => {
    const result = fillUuidAttributesDeep(
      models.article,
      {
        main: { label: 'a' },
        parts: [{ label: 'b' }, { label: 'c', uuid: existing }],
        zone: [
          { __component: 'part', label: 'd' },
          { __component: 'text', body: 'e' },
        ],
      },
      getModel
    )

    assert.match(result.uuid, UUID_V4)
    assert.match(result.main.uuid, UUID_V4)
    assert.match(result.parts[0].uuid, UUID_V4)
    assert.equal(result.parts[1].uuid, existing)
    assert.match(result.zone[0].uuid, UUID_V4)
    assert.deepEqual(result.zone[1], { __component: 'text', body: 'e' })
  })

  it('does not mutate the data it was given', () => {
    const data = { title: 'a', main: { label: 'a' }, parts: [{ label: 'b' }] }
    const snapshot = JSON.parse(JSON.stringify(data))

    fillUuidAttributesDeep(models.article, data, getModel)

    assert.deepEqual(data, snapshot)
  })

  it('does not add keys for attributes missing from the payload', () => {
    assert.deepEqual(Object.keys(fillUuidAttributesDeep(models.article, { title: 'a' }, getModel)).sort(), [
      'title',
      'uuid',
    ])
    assert.deepEqual(fillUuidAttributesDeep(models.article, { title: 'a', main: null }, getModel, false), {
      title: 'a',
      main: null,
    })
  })

  it('leaves an existing entry and its existing components untouched', () => {
    const result = fillUuidAttributesDeep(
      models.article,
      { title: 'a', parts: [{ id: 1 }, { label: 'new' }] },
      getModel,
      false
    )

    assert.equal('uuid' in result, false)
    assert.deepEqual(result.parts[0], { id: 1 })
    assert.match(result.parts[1].uuid, UUID_V4)
  })

  it('ignores unknown components and data that is not an object', () => {
    assert.deepEqual(
      fillUuidAttributesDeep(
        models.article,
        { uuid: existing, zone: [{ __component: 'unknown', a: 1 }, 'x'] },
        getModel
      ),
      {
        uuid: existing,
        zone: [{ __component: 'unknown', a: 1 }, 'x'],
      }
    )
    assert.equal(fillUuidAttributesDeep(models.article, undefined, getModel), undefined)
  })
})
