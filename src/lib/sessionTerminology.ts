/** Present legacy domain wording generically without rewriting stored question snapshots. */
export function sessionQuestionLabel(text: string): string {
  return text
    .replace(/\bon deck\b/gi, 'in session')
    .replace(/\bbeen swimming\/in water \(other than bathing\)\b/gi, 'participated in any activity')
    .replace(/\bbeen swimming or in the water \(other than bathing\)\b/gi, 'participated in any activity')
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
