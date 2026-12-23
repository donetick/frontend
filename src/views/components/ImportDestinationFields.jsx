import { FolderOutlined } from '@mui/icons-material'
import {
  Alert,
  Button,
  FormControl,
  FormLabel,
  Option,
  Select,
  Stack,
  Typography,
} from '@mui/joy'
import PropTypes from 'prop-types'
import { useTranslation } from 'react-i18next'

import EditorSection from '../ChoreEdit/EditorSection'

export default function ImportDestinationFields({
  defaultOpen = false,
  disabled,
  workspace,
}) {
  const { t } = useTranslation('chores')
  const { projectId, projects, sectionId, sections } = workspace
  return (
    <EditorSection
      section='import-destination'
      title={t('bulkImport.project')}
      icon={FolderOutlined}
      summary={workspace.destinationSummary}
      collapsible
      defaultOpen={defaultOpen}
      error={workspace.sectionsFailed}
    >
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <Select
          aria-label={t('bulkImport.project')}
          value={projectId}
          disabled={disabled}
          onChange={(_, value) => {
            if (value !== null) workspace.setProjectId(value)
          }}
          sx={{ flex: 1, minWidth: 0, alignSelf: { sm: 'flex-end' } }}
        >
          <Option value='default'>{t('addTask.defaultProject')}</Option>
          {projects.map(project => (
            <Option key={project.id} value={project.id}>
              {project.name}
            </Option>
          ))}
        </Select>
        {projectId !== 'default' && (
          <FormControl sx={{ flex: 1, minWidth: 0 }}>
            <FormLabel>{t('bulkImport.section')}</FormLabel>
            <Select
              value={sectionId ?? ''}
              disabled={
                disabled ||
                workspace.sectionsLoading ||
                workspace.sectionsFailed
              }
              onChange={(_, value) => workspace.setSectionId(value || null)}
            >
              <Option value=''>{t('bulkImport.noSection')}</Option>
              {sections.map(section => (
                <Option key={section.id} value={section.id}>
                  {section.name}
                </Option>
              ))}
            </Select>
            {workspace.sectionsLoading && (
              <Typography level='body-xs' role='status'>
                {t('templateLibrary.loadingSections')}
              </Typography>
            )}
          </FormControl>
        )}
      </Stack>
      {workspace.sectionsFailed && (
        <Alert
          color='danger'
          endDecorator={
            <Button
              size='sm'
              variant='plain'
              color='danger'
              onClick={workspace.retrySections}
            >
              {t('templateLibrary.tryAgain')}
            </Button>
          }
        >
          {t('bulkImport.loadFailed')}
        </Alert>
      )}
    </EditorSection>
  )
}

ImportDestinationFields.propTypes = {
  defaultOpen: PropTypes.bool,
  disabled: PropTypes.bool,
  workspace: PropTypes.object.isRequired,
}
