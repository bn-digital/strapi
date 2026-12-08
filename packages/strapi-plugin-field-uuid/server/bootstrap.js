'use strict'
const { fillUuidAttributes, fillUuidAttributesDeep } = require('./utils/uuid')

/**
 * The admin panel generates the value in the browser, so entries created through REST, GraphQL,
 * the Entity Service or the Query Engine would be stored without one. Generate it here as well.
 *
 * @param {import('@strapi/strapi').Strapi} strapi
 */
module.exports = ({ strapi }) => {
  const getModel = uid => (uid ? strapi.getModel(uid) : undefined)

  // Runs before the Entity Service validation, so that a "required" UUID field can be omitted from the payload
  strapi.entityService.decorate(service => ({
    create(uid, params = {}) {
      return service.create.call(this, uid, {
        ...params,
        data: fillUuidAttributesDeep(getModel(uid), params.data, getModel),
      })
    },
    update(uid, entityId, params = {}) {
      return service.update.call(this, uid, entityId, {
        ...params,
        data: fillUuidAttributesDeep(getModel(uid), params.data, getModel, false),
      })
    },
  }))

  // Covers everything that does not go through the Entity Service (e.g. `strapi.db.query(uid).create()`)
  strapi.db.lifecycles.subscribe({
    beforeCreate({ model, params }) {
      fillUuidAttributes(model, params?.data)
    },
    beforeCreateMany({ model, params }) {
      if (Array.isArray(params?.data)) {
        params.data.forEach(data => fillUuidAttributes(model, data))
      }
    },
  })
}
