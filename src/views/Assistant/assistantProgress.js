// The chat endpoint sends one response, not progress events. These are wait
// states based on measured time, not steps the assistant claims to have taken.
export const getAssistantWaitStatus = (startedAt, now) => {
  const seconds = Math.max(0, Math.floor((now - startedAt) / 1000))
  const phase =
    seconds >= 25 ? 'longWait' : seconds >= 8 ? 'stillWorking' : 'working'
  const minutes = Math.floor(seconds / 60)
  return {
    phase,
    elapsed:
      seconds >= 4
        ? `${minutes}:${String(seconds % 60).padStart(2, '0')}`
        : null,
  }
}
