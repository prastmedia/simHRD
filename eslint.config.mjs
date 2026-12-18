import securityRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    files: ['firestore.rules'],
    ...securityRulesPlugin.configs['flat/recommended'],
  },
];
