// The API stores a local hour in the profile's timezone. Format the wall
// clock value without converting it to the device's timezone.
export const digestTime = (hour, fmt) => fmt.time(new Date(2000, 0, 1, hour))

export const summaryStatus = (preference, t, fmt) => {
  if (!preference?.effective) return null
  const { daily_digest: daily, weekly_digest: weekly } = preference.effective
  if (!daily && !weekly) return t('notifications.summariesOff')
  const time = digestTime(preference.digestHour ?? 8, fmt)
  if (daily && weekly) return t('notifications.bothAt', { time })
  return t(daily ? 'notifications.dailyAt' : 'notifications.weeklyAt', { time })
}
