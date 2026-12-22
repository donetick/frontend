import {
  Add,
  FolderOpen,
  KeyboardArrowDown,
  RadioButtonChecked,
  RadioButtonUnchecked,
  Settings,
} from '@mui/icons-material'
import {
  Avatar,
  Box,
  Button,
  Divider,
  ListItemContent,
  ListItemDecorator,
  Menu,
  MenuItem,
  Typography,
} from '@mui/joy'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import KeyboardShortcutHint from '../../components/common/KeyboardShortcutHint'
import { usePageShortcutScope } from '../../contexts/KeyboardShortcutScopeContext'
import { PAYWALL_REASON, usePaywall } from '../../contexts/PaywallContext'
import LABEL_COLORS, {
  getTextColorFromBackgroundColor,
} from '../../utils/Colors'
import { canCreateProject } from '../../utils/entitlements'
import { getIconComponent } from '../../utils/ProjectIcons'
import ProjectModal from '../Modals/Inputs/ProjectModal'
import { useProjects } from '../Projects/ProjectQueries'
import { ProjectAccessIcon } from '../Projects/ProjectVisibilityField'

const ProjectSelector = ({
  onProjectSelect,
  selectedProject = 'Default Project',
  showKeyboardShortcuts = false,
}) => {
  const { t } = useTranslation('projects')
  const { data: projects = [], isLoading } = useProjects()
  const { isPlus, showPaywall } = usePaywall()
  const navigate = useNavigate()
  // Stays mounted underneath modals (it's part of the page toolbar), so its
  // own Cmd+E must defer to whatever modal currently owns the keyboard —
  // see KeyboardShortcutScopeContext.
  const isPageShortcutActive = usePageShortcutScope()

  const [anchorEl, setAnchorEl] = useState(null)
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [isKeyboardNavigating, setIsKeyboardNavigating] = useState(false)
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false)
  const menuRef = useRef(null)
  const buttonRef = useRef(null)

  const defaultProjects = projects

  // Check if selected project still exists, if not fallback to default
  const selectedProjectExists = defaultProjects.some(
    p => p.name === selectedProject,
  )
  const effectiveSelectedProject = selectedProjectExists
    ? selectedProject
    : 'Default Project'

  // Notify parent if selected project was deleted
  useEffect(() => {
    if (!selectedProjectExists && selectedProject !== 'Default Project') {
      const defaultProject = defaultProjects.find(
        p => p.id === 'default' || p.name === 'Default Project',
      )
      if (defaultProject) {
        onProjectSelect?.(defaultProject)
      }
    }
  }, [selectedProjectExists, selectedProject, defaultProjects, onProjectSelect])

  const handleMenuOpen = event => {
    setAnchorEl(event.currentTarget)
    setIsKeyboardNavigating(false)
  }

  const handleMenuClose = () => {
    setAnchorEl(null)
  }

  const handleProjectSelect = project => {
    onProjectSelect?.(project)
    handleMenuClose()
  }

  const handleAddProjectClick = () => {
    handleMenuClose()
    if (!canCreateProject(projects.length, isPlus)) {
      showPaywall(PAYWALL_REASON.PROJECT_LIMIT)
      return
    }
    setIsProjectModalOpen(true)
  }

  const handleProjectModalSave = project => {
    handleProjectSelect(project)
  }

  const handleManageProjects = () => {
    navigate('/projects')
    handleMenuClose()
  }

  useEffect(() => {
    const handleMenuOutsideClick = event => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        handleMenuClose()
      }
    }

    document.addEventListener('mousedown', handleMenuOutsideClick)
    return () => {
      document.removeEventListener('mousedown', handleMenuOutsideClick)
    }
  }, [])

  // Keyboard shortcut handler
  useEffect(() => {
    const handleKeyDown = event => {
      if (!isPageShortcutActive) return

      const isHoldingCmdOrCtrl = event.ctrlKey || event.metaKey

      // Cmd/Ctrl + E to open project menu. Repeat-guarded so holding the
      // combo can't toggle the menu open/closed repeatedly; arrow-key
      // navigation below is deliberately left free to repeat.
      if (isHoldingCmdOrCtrl && event.key === 'e') {
        if (event.repeat) return
        event.preventDefault()
        if (!anchorEl) {
          setAnchorEl(buttonRef.current)
          setSelectedIndex(0)
          setIsKeyboardNavigating(true)
        } else {
          handleMenuClose()
        }
        return
      }

      // Only handle navigation keys when menu is open
      if (!anchorEl) return

      switch (event.key) {
        case 'ArrowDown':
          event.preventDefault()
          setIsKeyboardNavigating(true)
          setSelectedIndex(prev =>
            prev < defaultProjects.length + 2 ? prev + 1 : prev,
          )
          break
        case 'ArrowUp':
          event.preventDefault()
          setIsKeyboardNavigating(true)
          setSelectedIndex(prev => (prev > 0 ? prev - 1 : prev))
          break
        case 'Enter':
          event.preventDefault()
          if (selectedIndex === 0) {
            // Hardcoded Default Project
            handleProjectSelect({
              id: 'default',
              name: 'Default Project',
              color: LABEL_COLORS[0].value,
              icon: 'FolderOpen',
            })
          } else if (selectedIndex <= defaultProjects.length) {
            // Projects from the array (offset by 1)
            handleProjectSelect(defaultProjects[selectedIndex - 1])
          } else if (selectedIndex === defaultProjects.length + 1) {
            handleAddProjectClick()
          } else {
            handleManageProjects()
          }
          break
        case 'Escape':
          event.preventDefault()
          handleMenuClose()
          break
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [
    anchorEl,
    selectedIndex,
    defaultProjects,
    isKeyboardNavigating,
    isPageShortcutActive,
  ])

  // Reset selected index when menu opens
  useEffect(() => {
    if (anchorEl) {
      setSelectedIndex(0)
    }
  }, [anchorEl])

  // Find the currently selected project
  const currentProject = defaultProjects.find(
    p => p.name === effectiveSelectedProject,
  )

  return (
    <>
      <Box sx={{ position: 'relative', display: 'inline-flex' }}>
        <Button
          ref={buttonRef}
          onClick={handleMenuOpen}
          variant='outlined'
          color='neutral'
          size='sm'
          sx={{
            '--Button-gap': '8px',
            height: 32,
            minHeight: 32,
            borderRadius: 'lg',
            minWidth: '150px',
            justifyContent: 'flex-start',
            pl: 0.75,
            pr: 1.25,
            maxWidth: '200px',
            borderColor: 'divider',
            bgcolor: 'background.surface',
            '&:hover': {
              bgcolor: 'background.level1',
              borderColor: 'neutral.outlinedHoverBorder',
            },
          }}
          title={t('selector.currentProjectTitle', {
            project: effectiveSelectedProject,
          })}
        >
          {(() => {
            const projectColor = currentProject?.color || LABEL_COLORS[0].value
            const IconComponent = getIconComponent(
              currentProject?.icon || 'FolderOpen',
            )
            return (
              <>
                <KeyboardArrowDown
                  sx={{
                    fontSize: 18,
                    flexShrink: 0,
                    color: 'text.tertiary',
                  }}
                />
                <Avatar
                  size='sm'
                  sx={{
                    width: 24,
                    height: 24,
                    bgcolor: projectColor,
                  }}
                >
                  <IconComponent
                    sx={{
                      fontSize: 14,
                      color: getTextColorFromBackgroundColor(projectColor),
                    }}
                  />
                </Avatar>
                <Typography
                  level='body-xs'
                  sx={{
                    marginInlineStart: '8px',
                    fontWeight: 500,
                    color: 'text.primary',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {effectiveSelectedProject === 'Default Project'
                    ? t('chores:toolbar.defaultProject')
                    : effectiveSelectedProject}
                </Typography>
              </>
            )
          })()}
        </Button>
        <KeyboardShortcutHint
          shortcut='E'
          show={showKeyboardShortcuts}
          sx={{
            position: 'absolute',
            top: -8,
            right: -8,
            zIndex: 1000,
          }}
        />
      </Box>

      <Menu
        ref={menuRef}
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={handleMenuClose}
        placement='bottom-start'
        sx={{
          minWidth: 280,
          p: 1,
          '--List-gap': '4px',
          boxShadow: 'var(--joy-shadow-lg)',
          border: '1px solid var(--joy-palette-divider)',
          borderRadius: 'var(--joy-radius-md)',
        }}
      >
        <MenuItem
          disabled
          sx={{
            borderRadius: 'var(--joy-radius-sm)',
            cursor: 'default',
            opacity: 1,
          }}
        >
          <ListItemDecorator sx={{ color: 'var(--joy-palette-primary-500)' }}>
            <FolderOpen />
          </ListItemDecorator>
          <ListItemContent>
            <Typography level='title-sm' sx={{ fontWeight: 600 }}>
              {t('selector.title')}
            </Typography>
          </ListItemContent>
        </MenuItem>

        <Divider sx={{ my: 1 }} />

        <MenuItem
          key={'default-project'}
          onClick={() =>
            handleProjectSelect({
              id: 'default',
              name: 'Default Project',
              color: LABEL_COLORS[0].value,
              icon: 'FolderOpen',
            })
          }
          onMouseEnter={() => setIsKeyboardNavigating(false)}
          sx={{
            borderRadius: 'var(--joy-radius-sm)',
            backgroundColor:
              effectiveSelectedProject === 'Default Project'
                ? 'var(--joy-palette-primary-softBg)'
                : selectedIndex === 0 && anchorEl && isKeyboardNavigating
                  ? 'var(--joy-palette-neutral-softHoverBg)'
                  : 'transparent',
            '&:hover': {
              backgroundColor:
                effectiveSelectedProject === 'Default Project'
                  ? 'var(--joy-palette-primary-softBg)'
                  : 'var(--joy-palette-neutral-softHoverBg)',
            },
            position: 'relative',
          }}
        >
          <ListItemDecorator>
            <Avatar
              size='sm'
              sx={{
                width: 24,
                height: 24,
                backgroundColor: LABEL_COLORS[0].value,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <FolderOpen
                sx={{
                  fontSize: 14,
                  color: getTextColorFromBackgroundColor(LABEL_COLORS[0].value),
                }}
              />
            </Avatar>
          </ListItemDecorator>
          <ListItemContent>
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <Typography
                level='body-sm'
                sx={{
                  fontWeight:
                    effectiveSelectedProject === 'Default Project' ? 600 : 400,
                  color:
                    effectiveSelectedProject === 'Default Project'
                      ? 'var(--joy-palette-primary-600)'
                      : 'var(--joy-palette-text-primary)',
                }}
              >
                {t('chores:toolbar.defaultProject')}
              </Typography>
              {effectiveSelectedProject === 'Default Project' ? (
                <RadioButtonChecked
                  sx={{
                    fontSize: '16px',
                    color: 'var(--joy-palette-primary-500)',
                  }}
                />
              ) : (
                <RadioButtonUnchecked
                  sx={{
                    fontSize: '16px',
                    color: 'var(--joy-palette-neutral-400)',
                  }}
                />
              )}
            </Box>
            <Typography
              level='body-xs'
              sx={{ color: 'var(--joy-palette-text-tertiary)' }}
            >
              {t('selector.builtInWorkspace')}
            </Typography>
          </ListItemContent>
        </MenuItem>
        {defaultProjects.map((project, index) => (
          <MenuItem
            key={project.id}
            onClick={() => handleProjectSelect(project)}
            onMouseEnter={() => setIsKeyboardNavigating(false)}
            sx={{
              borderRadius: 'var(--joy-radius-sm)',
              backgroundColor:
                effectiveSelectedProject === project.name
                  ? 'var(--joy-palette-primary-softBg)'
                  : selectedIndex === index + 1 &&
                      anchorEl &&
                      isKeyboardNavigating
                    ? 'var(--joy-palette-neutral-softHoverBg)'
                    : 'transparent',
              '&:hover': {
                backgroundColor:
                  effectiveSelectedProject === project.name
                    ? 'var(--joy-palette-primary-softBg)'
                    : 'var(--joy-palette-neutral-softHoverBg)',
              },
              position: 'relative',
            }}
          >
            <ListItemDecorator>
              <Avatar
                size='sm'
                sx={{
                  width: 24,
                  height: 24,
                  backgroundColor: project.color || LABEL_COLORS[0].value,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {(() => {
                  const IconComponent = getIconComponent(
                    project.icon || 'FolderOpen',
                  )
                  return (
                    <IconComponent
                      sx={{
                        fontSize: 14,
                        color: getTextColorFromBackgroundColor(
                          project.color || LABEL_COLORS[0].value,
                        ),
                      }}
                    />
                  )
                })()}
              </Avatar>
            </ListItemDecorator>
            <ListItemContent>
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <Typography
                  level='body-sm'
                  sx={{
                    fontWeight:
                      effectiveSelectedProject === project.name ? 600 : 400,
                    color:
                      effectiveSelectedProject === project.name
                        ? 'var(--joy-palette-primary-600)'
                        : 'var(--joy-palette-text-primary)',
                  }}
                >
                  {project.name}
                  <ProjectAccessIcon
                    project={project}
                    sx={{
                      fontSize: 14,
                      ml: 0.5,
                      verticalAlign: 'text-bottom',
                    }}
                  />
                </Typography>
                {effectiveSelectedProject === project.name ? (
                  <RadioButtonChecked
                    sx={{
                      fontSize: '16px',
                      color: 'var(--joy-palette-primary-500)',
                    }}
                  />
                ) : (
                  <RadioButtonUnchecked
                    sx={{
                      fontSize: '16px',
                      color: 'var(--joy-palette-neutral-400)',
                    }}
                  />
                )}
              </Box>
              {project.id === 'default' && (
                <Typography
                  level='body-xs'
                  sx={{ color: 'var(--joy-palette-text-tertiary)' }}
                >
                  {t('selector.builtInWorkspace')}
                </Typography>
              )}
            </ListItemContent>
          </MenuItem>
        ))}

        <Divider sx={{ my: 1 }} />

        <MenuItem
          onClick={handleAddProjectClick}
          onMouseEnter={() => setIsKeyboardNavigating(false)}
          sx={{
            borderRadius: 'var(--joy-radius-sm)',
            backgroundColor:
              selectedIndex === defaultProjects.length + 1 &&
              anchorEl &&
              isKeyboardNavigating
                ? 'var(--joy-palette-success-softHoverBg)'
                : 'transparent',
            '&:hover': {
              backgroundColor: 'var(--joy-palette-success-softHoverBg)',
            },
          }}
        >
          <ListItemDecorator sx={{ color: 'var(--joy-palette-success-500)' }}>
            <Add />
          </ListItemDecorator>
          <ListItemContent>
            <Typography
              level='body-sm'
              sx={{
                fontWeight: 500,
              }}
            >
              {t('selector.createNew')}
            </Typography>
            <Typography
              level='body-xs'
              sx={{ color: 'var(--joy-palette-text-tertiary)' }}
            >
              {t('selector.createNewDescription')}
            </Typography>
          </ListItemContent>
        </MenuItem>

        <MenuItem
          onClick={handleManageProjects}
          onMouseEnter={() => setIsKeyboardNavigating(false)}
          sx={{
            borderRadius: 'var(--joy-radius-sm)',
            backgroundColor:
              selectedIndex === defaultProjects.length + 2 &&
              anchorEl &&
              isKeyboardNavigating
                ? 'var(--joy-palette-neutral-softHoverBg)'
                : 'transparent',
            '&:hover': {
              backgroundColor: 'var(--joy-palette-neutral-softHoverBg)',
            },
          }}
        >
          <ListItemDecorator sx={{ color: 'var(--joy-palette-neutral-500)' }}>
            <Settings />
          </ListItemDecorator>
          <ListItemContent>
            <Typography
              level='body-sm'
              sx={{
                fontWeight: 500,
              }}
            >
              {t('selector.manage')}
            </Typography>
            <Typography
              level='body-xs'
              sx={{ color: 'var(--joy-palette-text-tertiary)' }}
            >
              {t('selector.manageDescription')}
            </Typography>
          </ListItemContent>
        </MenuItem>
      </Menu>

      <ProjectModal
        isOpen={isProjectModalOpen}
        onClose={() => setIsProjectModalOpen(false)}
        onSave={handleProjectModalSave}
        project={null}
      />
    </>
  )
}

export default ProjectSelector
