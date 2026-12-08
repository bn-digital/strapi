'use strict'
const { v4 } = require('uuid')
const plugin = require('../../admin/src/pluginId')

const customField = `plugin::${plugin}.uuid`

const isEmpty = value => value === undefined || value === null || value === ''

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value)

/**
 * Names of the attributes of a model that use the UUID custom field
 *
 * @param {{ attributes?: Record<string, { customField?: string }> }} model
 * @return {string[]}
 */
const getUuidAttributes = model =>
  Object.entries(model?.attributes ?? {})
    .filter(([, attribute]) => attribute?.customField === customField)
    .map(([name]) => name)

/**
 * Generates a UUID v4 for every UUID field of the model that has no value yet.
 * Values that are already set are left untouched. Mutates and returns `data`.
 *
 * @param {{ attributes?: Record<string, { customField?: string }> }} model
 * @param {Record<string, unknown>} data
 * @return {Record<string, unknown>}
 */
const fillUuidAttributes = (model, data) => {
  if (!isRecord(data)) {
    return data
  }

  getUuidAttributes(model).forEach(name => {
    if (isEmpty(data[name])) {
      data[name] = v4()
    }
  })

  return data
}

/**
 * Same as `fillUuidAttributes`, but also walks through the components and dynamic zones of the entry
 * and returns a copy instead of mutating `data`. Nested components that already exist (have an `id`)
 * are left untouched, as well as the entry itself when `isNew` is `false`.
 *
 * @param {{ attributes?: Record<string, { type?: string, component?: string, customField?: string }> }} model
 * @param {Record<string, unknown>} data
 * @param {(uid: string) => object | undefined} getModel
 * @param {boolean} [isNew]
 * @return {Record<string, unknown>}
 */
const fillUuidAttributesDeep = (model, data, getModel, isNew = true) => {
  if (!isRecord(data)) {
    return data
  }

  const fill = (uid, value) =>
    isRecord(value) ? fillUuidAttributesDeep(getModel(uid), value, getModel, isEmpty(value.id)) : value
  const result = isNew ? fillUuidAttributes(model, { ...data }) : { ...data }

  Object.entries(model?.attributes ?? {}).forEach(([name, attribute]) => {
    const value = result[name]

    if (isEmpty(value)) {
      return
    }

    if (attribute?.type === 'component') {
      result[name] = Array.isArray(value)
        ? value.map(item => fill(attribute.component, item))
        : fill(attribute.component, value)
    } else if (attribute?.type === 'dynamiczone' && Array.isArray(value)) {
      result[name] = value.map(item => fill(item?.__component, item))
    }
  })

  return result
}

module.exports = {
  customField,
  getUuidAttributes,
  fillUuidAttributes,
  fillUuidAttributesDeep,
}
