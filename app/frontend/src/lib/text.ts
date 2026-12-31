/** Para procurar: sem acento e sem maiúscula. */
export const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
