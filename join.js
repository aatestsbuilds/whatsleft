'use strict';
// The invite is after the # in the address, which browsers never send to a website. This page only copies it.
const i = Split.readInvite(location.hash), copy = document.getElementById('copy'), done = document.getElementById('done');
if (!i) { document.getElementById('bad').hidden = false; copy.disabled = true; }
copy.addEventListener('click', async () => {
  const value = Split.invite(i.gid, i.token, i.key);
  try { await navigator.clipboard.writeText(value); done.textContent = 'Copied. Now open What\'s Left.'; }
  catch (e) { done.textContent = value; }
});
