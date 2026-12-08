'use strict'
const assert = require('node:assert/strict')
const { describe, it } = require('node:test')
const server = require('../strapi-server')
const { customField } = require('../server/utils/uuid')

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const existing = '11111111-1111-4111-8111-111111111111'
const model = {
  uid: 'api::article.article',
  attributes: { title: { type: 'string' }, uuid: { type: 'uid', customField } },
}

const setup = () => {
  const calls = []
  const service = {
    create: async (uid, params) => calls.push(['create', uid, params]),
    update: async (uid, id, params) => calls.push(['update', uid, id, params]),
  }
  const strapi = {
    getModel: uid => (uid === model.uid ? model : undefined),
    entityService: { decorate: decorator => Object.assign(strapi.entityService, decorator(service)) },
    db: { lifecycles: { subscribe: subscriber => (strapi.subscriber = subscriber) } },
  }

  server.bootstrap({ strapi })

  return { strapi, calls }
}

describe('bootstrap', () => {
  it('is exposed by the server entry point of the plugin', () => {
    assert.equal(typeof server.bootstrap, 'function')
    assert.equal(typeof server.register, 'function')
  })

  it('generates the UUID before the Entity Service creates an entry', async () => {
    const { strapi, calls } = setup()

    await strapi.entityService.create(model.uid, { data: { title: 'a' }, populate: ['b'] })
    await strapi.entityService.create(model.uid, { data: { title: 'a', uuid: existing } })

    assert.match(calls[0][2].data.uuid, UUID_V4)
    assert.deepEqual(calls[0][2].populate, ['b'])
    assert.equal(calls[1][2].data.uuid, existing)
  })

  it('does not generate a UUID when the Entity Service updates an entry', async () => {
    const { strapi, calls } = setup()

    await strapi.entityService.update(model.uid, 1, { data: { title: 'b' } })

    assert.deepEqual(calls[0], ['update', model.uid, 1, { data: { title: 'b' } }])
  })

  it('passes calls without data or for other content types through', async () => {
    const { strapi, calls } = setup()

    await strapi.entityService.create(model.uid)
    await strapi.entityService.create('api::other.other', { data: { title: 'a' } })

    assert.deepEqual(calls[0][2], { data: undefined })
    assert.deepEqual(calls[1][2], { data: { title: 'a' } })
  })

  it('generates the UUID in the beforeCreate and beforeCreateMany lifecycles', () => {
    const { strapi } = setup()
    const one = { params: { data: { title: 'a' } }, model }
    const many = { params: { data: [{ title: 'a' }, { title: 'b', uuid: existing }] }, model }

    strapi.subscriber.beforeCreate(one)
    strapi.subscriber.beforeCreateMany(many)

    assert.match(one.params.data.uuid, UUID_V4)
    assert.match(many.params.data[0].uuid, UUID_V4)
    assert.equal(many.params.data[1].uuid, existing)
  })

  it('does not subscribe to update lifecycles', () => {
    const { strapi } = setup()

    assert.deepEqual(Object.keys(strapi.subscriber).sort(), ['beforeCreate', 'beforeCreateMany'])
  })
})
