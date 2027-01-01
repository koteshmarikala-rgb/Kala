/** A first guess at a username. Names in other scripts give nothing to go on, so those start empty. */
export const usernameFrom = (name: string) => {
  const plain = name.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g, '').trim().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 20);
  return plain.length >= 3 ? plain : '';
};
