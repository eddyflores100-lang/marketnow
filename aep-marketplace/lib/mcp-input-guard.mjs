/** Validate the exact schema subset declared by the remote MCP tools. */
export function validateToolArguments(schema, value, path = 'arguments') {
  const type = schema.type;
  const validType = type === 'object' ? value !== null && typeof value === 'object' && !Array.isArray(value)
    : type === 'array' ? Array.isArray(value)
    : type === 'integer' ? Number.isInteger(value)
    : type === 'number' ? typeof value === 'number' && Number.isFinite(value)
    : !type || typeof value === type;
  if (!validType) return path + ' must be ' + type;
  if (schema.enum && !schema.enum.includes(value)) return path + ' has unsupported value';
  if (typeof value === 'string' && schema.maxLength !== undefined && value.length > schema.maxLength) return path + ' exceeds size limit';
  if (typeof value === 'number' && ((schema.minimum !== undefined && value < schema.minimum) || (schema.maximum !== undefined && value > schema.maximum))) return path + ' outside allowed range';
  if (type === 'object' && schema.properties) {
    for (const field of schema.required || []) if (!Object.hasOwn(value,field)) return path+'.'+field+' is required';
    for (const field of Object.keys(value)) {
      if (!Object.hasOwn(schema.properties,field)) return path+'.'+field+' is not supported';
      const err=validateToolArguments(schema.properties[field],value[field],path+'.'+field);
      if(err)return err;
    }
  }
  if (type === 'array' && schema.items) for (let i=0;i<value.length;i++) {
    const err=validateToolArguments(schema.items,value[i],path+'['+i+']');
    if(err)return err;
  }
  return null;
}
