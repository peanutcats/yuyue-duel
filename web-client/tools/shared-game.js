'use strict';
// Load the same simulation used by the static browser release, without a server checkout.
const Y = require('../js/core');
for (const name of ['roster','match','skill-replay-scenes','ai','court3d']) require('../js/' + name);
module.exports = Y;
