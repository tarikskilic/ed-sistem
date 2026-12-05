const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function gecerliEposta(eposta) {
  if (!eposta || typeof eposta !== 'string') return false;
  const trimmed = eposta.trim();
  return trimmed.length <= 254 && EMAIL_RE.test(trimmed);
}

module.exports = { gecerliEposta, EMAIL_RE };
