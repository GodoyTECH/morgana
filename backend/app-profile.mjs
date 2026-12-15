export const profileForRole = role => ({
  admin:'gestao',
  owner:'gestao',
  caretaker:'zelador',
  cleaner:'limpeza',
  resident:'morador'
})[role];

export const appProfiles = new Set(['gestao','zelador','limpeza','morador']);
