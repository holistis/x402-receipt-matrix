// A small JSON Schema validator (the subset these schemas use). No dependencies.
// Supported keywords: type, enum, const, required, properties, additionalProperties, items, minItems, minLength, pattern, minimum, $ref to #/$defs/name.
// validate(value, schema) returns a list of error strings; an empty list means the value fits the schema.

const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v)
const matchesType = (v, t) => (t === 'number' ? typeof v === 'number' : typeOf(v) === t)

export function validate(value, schema, root = schema, at = '$') {
  if (schema.$ref) {
    const name = schema.$ref.replace('#/$defs/', '')
    if (!root.$defs || !root.$defs[name]) return [`${at}: unknown $ref ${schema.$ref}`]
    return validate(value, root.$defs[name], root, at)
  }
  const errors = []
  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type]
    if (!types.some((t) => matchesType(value, t))) return [`${at}: expected ${types.join(' or ')}, got ${typeOf(value)}`]
  }
  if ('const' in schema && value !== schema.const) errors.push(`${at}: expected ${JSON.stringify(schema.const)}`)
  if (schema.enum && !schema.enum.includes(value)) errors.push(`${at}: ${JSON.stringify(value)} is not one of ${schema.enum.map((e) => JSON.stringify(e)).join(', ')}`)
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) errors.push(`${at}: shorter than ${schema.minLength}`)
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) errors.push(`${at}: does not match ${schema.pattern}`)
  }
  if (typeof value === 'number' && schema.minimum !== undefined && value < schema.minimum) errors.push(`${at}: below ${schema.minimum}`)
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) errors.push(`${at}: fewer than ${schema.minItems} items`)
    if (schema.items) value.forEach((v, i) => errors.push(...validate(v, schema.items, root, `${at}[${i}]`)))
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const k of schema.required || []) if (!(k in value)) errors.push(`${at}: missing ${k}`)
    const props = schema.properties || {}
    for (const [k, v] of Object.entries(value)) {
      if (k in props) errors.push(...validate(v, props[k], root, `${at}.${k}`))
      else if (schema.additionalProperties === false) errors.push(`${at}: unexpected field ${k}`)
      else if (schema.additionalProperties && typeof schema.additionalProperties === 'object') errors.push(...validate(v, schema.additionalProperties, root, `${at}.${k}`))
    }
  }
  return errors
}
