export function deviceLabel(agent: string) {
  let browser = '未知浏览器';
  if (/Edg\//i.test(agent)) browser = 'Edge';
  else if (/Firefox\//i.test(agent)) browser = 'Firefox';
  else if (/Chrome\//i.test(agent) || /CriOS\//i.test(agent)) browser = 'Chrome';
  else if (/Safari\//i.test(agent)) browser = 'Safari';
  let os = '未知系统';
  if (/Windows/i.test(agent)) os = 'Windows';
  else if (/Android/i.test(agent)) os = 'Android';
  else if (/iPhone|iPad/i.test(agent)) os = 'iOS / iPadOS';
  else if (/Macintosh|Mac OS/i.test(agent)) os = 'macOS';
  else if (/Linux/i.test(agent)) os = 'Linux';
  return `${os} · ${browser}`;
}
