import exec from 'k6/execution';

function randomSuffix() {
  return Math.random().toString(36).slice(2, 8);
}

// Identidade única por iteração do fluxo de compra (VU + iteração + tempo +
// aleatoriedade), evitando e-mails repetidos entre VUs e entre execuções.
export function generateUniqueUser(profile) {
  const uniqueId = [
    Date.now(),
    exec.vu.idInTest,
    exec.vu.iterationInScenario,
    randomSuffix(),
  ].join('-');

  return {
    name: `${profile.namePrefix} ${uniqueId}`,
    email: `${profile.usernamePrefix}+${uniqueId}@${profile.emailDomain}`,
    username: `${profile.usernamePrefix}_${uniqueId}`,
  };
}

// Versão para o setup(), onde os dados de VU/iteração não existem.
export function generateSetupUser(profile, index) {
  const uniqueId = [Date.now(), index, randomSuffix()].join('-');

  return {
    name: `${profile.namePrefix} ${uniqueId}`,
    email: `${profile.usernamePrefix}+${uniqueId}@${profile.emailDomain}`,
    username: `${profile.usernamePrefix}_${uniqueId}`,
  };
}
