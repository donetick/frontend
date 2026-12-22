// Who new tasks go to and who sees them, as last saved on this device.

const KEYS = {
  anyone: 'defaultAnyoneSetting',
  assignees: 'defaultAssigneeSetting',
  isPrivate: 'defaultPrivacySetting',
}

const readStored = key => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? undefined
  } catch {
    return undefined
  }
}

export const readNewTaskDefaults = () => ({
  anyone: readStored(KEYS.anyone),
  assignees: readStored(KEYS.assignees),
  isPrivate: readStored(KEYS.isPrivate),
})

export const saveNewTaskDefaults = defaults =>
  Object.entries(defaults).forEach(([key, value]) => {
    if (value !== undefined) {
      localStorage.setItem(KEYS[key], JSON.stringify(value))
    }
  })

/** The project the task list is showing; new tasks go there. */
export const readSelectedProjectId = () => readStored('selectedProject')?.id
