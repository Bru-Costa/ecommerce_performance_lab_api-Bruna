import { SharedArray } from 'k6/data';

export const searchTerms = new SharedArray('termos de busca', function () {
  return JSON.parse(open('./searchTerms.json'));
});

export const userProfiles = new SharedArray('perfis de cadastro', function () {
  return JSON.parse(open('./users.json'));
});
