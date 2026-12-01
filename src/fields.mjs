export const SCALAR_FIELD = 21888242871839275222246405745257275088548364400416034343698204186575808495617n

export function hasKeys(value, keys) {
    return value !== null && typeof value === "object" && !Array.isArray(value)
        && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key))
}

export function isField(value, limit = SCALAR_FIELD) {
    return typeof value === "string" && value.length <= 77 && /^(0|[1-9][0-9]*)$/.test(value)
        && BigInt(value).toString() === value && BigInt(value) < limit
}
