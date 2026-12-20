import { Add, DeleteOutline, TitleOutlined } from '@mui/icons-material'
import {
  Box,
  Button,
  FormControl,
  FormHelperText,
  FormLabel,
  IconButton,
  Input,
  Stack,
  Typography,
} from '@mui/joy'
import PropTypes from 'prop-types'
import { useTranslation } from 'react-i18next'

import EditorSection from '../ChoreEdit/EditorSection'

export default function TemplatePersonalization({
  children,
  instances,
  onInstancesChange,
  onValueChange,
  template,
}) {
  const { t } = useTranslation('chores')
  const inputs = template.inputs
  const summary = instances
    .map(
      (values, index) =>
        String(values[inputs[0]?.name] ?? '').trim() ||
        t('templateLibrary.item', { number: index + 1 }),
    )
    .join(', ')
  return (
    <Box
      sx={{
        // Match the modal body gutters so sections span its full width while
        // EditorSection keeps the controls aligned with the rest of the content.
        alignSelf: 'center',
        width: {
          xs: 'calc(100% + 32px)',
          sm: 'calc(100% + 48px)',
        },
        '& > :last-child': { borderBottom: 0 },
      }}
    >
      <EditorSection
        section='template-items'
        title={t('templateLibrary.items')}
        error={instances.some(values =>
          inputs.some(
            input => input.required && !String(values[input.name] ?? '').trim(),
          ),
        )}
        icon={TitleOutlined}
        summary={summary}
        collapsible
        defaultOpen
      >
        <Stack spacing={2}>
          <Typography level='body-sm' textColor='text.tertiary'>
            {t('templateLibrary.instancesHint')}
          </Typography>
          {instances.map((values, instance) => (
            <Box
              key={instance}
              sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}
            >
              <Stack spacing={1.5} sx={{ flex: 1, minWidth: 0 }}>
                {instances.length > 1 && (
                  <Typography level='body-xs'>
                    {t('templateLibrary.item', { number: instance + 1 })}
                  </Typography>
                )}
                {inputs.map(input => {
                  const missing =
                    input.required && !String(values[input.name] ?? '').trim()
                  return (
                    <FormControl
                      key={input.name}
                      required={input.required}
                      error={missing}
                    >
                      <FormLabel>{input.label}</FormLabel>
                      <Input
                        value={values[input.name] ?? ''}
                        onChange={event =>
                          onValueChange(
                            instance,
                            input.name,
                            event.target.value,
                          )
                        }
                      />
                      {missing && (
                        <FormHelperText>
                          {t('templateLibrary.nameRequired')}
                        </FormHelperText>
                      )}
                      {!input.required && (
                        <FormHelperText>
                          {t('bulkImport.optional')}
                        </FormHelperText>
                      )}
                    </FormControl>
                  )
                })}
              </Stack>
              {instances.length > 1 && (
                <IconButton
                  variant='plain'
                  color='danger'
                  aria-label={t('templateLibrary.removeItem', {
                    number: instance + 1,
                  })}
                  onClick={() =>
                    onInstancesChange(
                      instances.filter((_, index) => index !== instance),
                    )
                  }
                  sx={{ mt: 4.5 }}
                >
                  <DeleteOutline />
                </IconButton>
              )}
            </Box>
          ))}
          <Button
            size='sm'
            variant='plain'
            startDecorator={<Add />}
            sx={{ alignSelf: 'flex-start' }}
            onClick={() =>
              onInstancesChange([
                ...instances,
                Object.fromEntries(
                  inputs.map(input => [input.name, input.default]),
                ),
              ])
            }
          >
            {t('templateLibrary.addInstance')}
          </Button>
        </Stack>
      </EditorSection>
      {children}
    </Box>
  )
}
TemplatePersonalization.propTypes = {
  children: PropTypes.node,
  instances: PropTypes.array.isRequired,
  onInstancesChange: PropTypes.func.isRequired,
  onValueChange: PropTypes.func.isRequired,
  template: PropTypes.object.isRequired,
}
