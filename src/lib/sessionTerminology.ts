/** Present legacy domain wording generically without rewriting stored question snapshots. */
export function sessionQuestionLabel(text: string): string {
  return text
    .replace(/\bon deck\b/gi, 'in session')
    .replace(/\bbeen (?:swimming|activity)\s*(?:\/|or\s)\s*in (?:the )?water \(other than bathing\)/gi, 'been in the water (other than bathing)')
    .replace(/\b(swimmers?|swimming|swam|coaches?|lessons?|pools?)\b/gi, (word) => {
      const lower = word.toLowerCase()
      const replacement = lower === 'swimmers' ? 'students'
        : lower === 'swimmer' ? 'student'
          : lower === 'swimming' || lower === 'swam' ? 'activity'
            : lower === 'coaches' ? 'instructors'
              : lower === 'coach' ? 'instructor'
                : lower === 'lessons' ? 'sessions'
                  : lower === 'lesson' ? 'session'
                    : lower === 'pools' ? 'locations'
                      : 'location'
      if (word === word.toUpperCase()) return replacement.toUpperCase()
      return word[0] === word[0].toUpperCase() ? replacement[0].toUpperCase() + replacement.slice(1) : replacement
    })
}
