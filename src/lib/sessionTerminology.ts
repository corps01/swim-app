/** Present legacy lesson wording as sessions without rewriting stored question snapshots. */
export function sessionQuestionLabel(text: string): string {
  return text.replace(/\blessons?\b/gi, (word) => {
    const session = word.toLowerCase() === 'lessons' ? 'sessions' : 'session'
    if (word === word.toUpperCase()) return session.toUpperCase()
    return word[0] === word[0].toUpperCase() ? session[0].toUpperCase() + session.slice(1) : session
  })
}
