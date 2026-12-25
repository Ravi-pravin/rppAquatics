const skipWhitespace = (source, start) => {
  let index = start;
  while (/\s/.test(source[index] || '')) index += 1;
  return index;
};

const findStringEnd = (source, start) => {
  let index = start + 1;
  while (index < source.length) {
    if (source[index] === '\\') {
      index += 2;
    } else if (source[index] === '"') {
      return index + 1;
    } else {
      index += 1;
    }
  }
  return source.length;
};

const findValueEnd = (source, start) => {
  if (source[start] === '"') return findStringEnd(source, start);
  if (source[start] === '{' || source[start] === '[') {
    const expectedClosers = [source[start] === '{' ? '}' : ']'];
    let index = start + 1;

    while (index < source.length && expectedClosers.length > 0) {
      const character = source[index];
      if (character === '"') {
        index = findStringEnd(source, index);
      } else if (character === '{' || character === '[') {
        expectedClosers.push(character === '{' ? '}' : ']');
        index += 1;
      } else if (character === '}' || character === ']') {
        expectedClosers.pop();
        index += 1;
      } else {
        index += 1;
      }
    }

    return index;
  }

  let index = start;
  while (index < source.length && !/[\s,}\]]/.test(source[index])) index += 1;
  return index;
};

export const readRawJsonObjectProperties = (rawBody, propertyNames) => {
  if (typeof rawBody !== 'string') return {};

  const source = rawBody.charCodeAt(0) === 0xfeff ? rawBody.slice(1) : rawBody;
  const wantedProperties = new Set(propertyNames);
  const values = {};
  let index = skipWhitespace(source, 0);
  if (source[index] !== '{') return values;
  index += 1;

  while (index < source.length) {
    index = skipWhitespace(source, index);
    if (source[index] === '}') break;

    const keyEnd = findStringEnd(source, index);
    const propertyName = JSON.parse(source.slice(index, keyEnd));
    index = skipWhitespace(source, keyEnd);
    if (source[index] !== ':') return {};
    const valueStart = skipWhitespace(source, index + 1);
    const valueEnd = findValueEnd(source, valueStart);

    if (wantedProperties.has(propertyName)) {
      values[propertyName] = source.slice(valueStart, valueEnd);
    }

    index = skipWhitespace(source, valueEnd);
    if (source[index] !== ',') break;
    index += 1;
  }

  return values;
};
