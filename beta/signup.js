// The sign-up forms. This runs without the 3D, so people can sign up if that fails.
{
  const forms = [...document.querySelectorAll('.signup')], fields = forms.map(f => f.elements.email), jump = document.querySelector('#jump');
  const { signup: save, key } = document.body.dataset, hot = window.claude?.hot;
  const say = (form, words) => { const p = form.querySelector('.hint'); p.textContent = words; p.classList.add('said'); };

  for (const form of forms) form.addEventListener('submit', async e => {
    e.preventDefault();
    const field = form.elements.email, button = form.querySelector('button'), email = field.value.trim();
    field.value = email;
    field.setAttribute('aria-invalid', !field.checkValidity());
    if (!field.checkValidity()) { say(form, 'That email looks off. Check it and try again.'); field.focus(); return; }
    if (!save) { say(form, 'Sign-ups aren’t open yet, so your email wasn’t saved.'); return; }
    button.disabled = true; say(form, 'Saving your spot');
    try {
      const r = await fetch(save, { method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body: JSON.stringify({ p_email: email }), signal: AbortSignal.timeout(15000) });
      if (r.status === 400) { say(form, 'That email looks off. Check it and try again.'); button.disabled = false; return; }
      if (!r.ok) throw new Error(r.status);
      fields.forEach(f => { f.value = ''; });
      say(form, 'You’re on the list. We’ll email you when you can try it.');
    } catch { say(form, 'That didn’t save. Try again in a minute.'); }
    button.disabled = false;
  });

  // One email, two places to type it.
  fields.forEach(f => f.addEventListener('input', () => { fields.forEach(o => { if (o !== f) o.value = f.value; }); hot?.snapshot?.(() => ({ email: f.value })); }));
  hot?.ready?.(d => { if (d?.email) fields.forEach(f => { f.value ||= d.email; }); });

  // The corner button shows only while no form is on screen.
  const seen = new Set(), watch = new IntersectionObserver(all => {
    all.forEach(x => seen[x.isIntersecting ? 'add' : 'delete'](x.target)); document.body.classList.toggle('past', !seen.size);
  });
  forms.forEach(f => watch.observe(f));
  jump.addEventListener('click', e => { e.preventDefault(); document.querySelector('#end').scrollIntoView(); fields.at(-1).focus({ preventScroll: true }); });
}
