// OpenAPI 3.0 꼴의 스키마로 값을 검사한다. 이 문서에 쓰인 규칙만 다룬다.
export function check(schema, value, path = "$", out = []) {
  if (out.length > 20) return out;
  if (value === null || value === undefined) {
    if (!schema.nullable) out.push(`${path}: 비어 있음`);
    return out;
  }
  if (schema.enum && !schema.enum.includes(value)) out.push(`${path}: ${JSON.stringify(value)} 는 허용값이 아님`);
  const is = {
    object: (v) => typeof v === "object" && !Array.isArray(v),
    array: Array.isArray,
    string: (v) => typeof v === "string",
    number: (v) => typeof v === "number",
    integer: Number.isInteger,
    boolean: (v) => typeof v === "boolean",
  }[schema.type];
  if (is && !is(value)) {
    out.push(`${path}: ${schema.type} 이어야 함`);
    return out;
  }
  if (schema.pattern && !new RegExp(schema.pattern).test(value)) out.push(`${path}: 꼴이 다름 ${value}`);
  if (schema.type === "array" && schema.items) value.slice(0, 60).forEach((v, i) => check(schema.items, v, `${path}[${i}]`, out));
  if (schema.type === "object" && schema.properties) {
    for (const k of schema.required ?? []) if (!(k in value)) out.push(`${path}.${k}: 없음`);
    for (const [k, v] of Object.entries(value)) {
      if (schema.properties[k]) check(schema.properties[k], v, `${path}.${k}`, out);
      else if (schema.additionalProperties === false) out.push(`${path}.${k}: 문서에 없는 칸`);
    }
  }
  return out;
}
