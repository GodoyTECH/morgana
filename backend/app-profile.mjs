export const profileForRole = role => ({
  admin:'gestao',
  owner:'gestao',
  caretaker:'zelador',
  resident:'morador'
})[role];

export const appProfiles = new Set(['gestao','zelador','morador']);
