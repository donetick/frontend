import {
  Box,
  List,
  ListItem,
  ListItemButton,
  ListItemContent,
  ListItemDecorator,
  Typography,
} from '@mui/joy'
import PropTypes from 'prop-types'
import { useTranslation } from 'react-i18next'

import { CHIPS } from './assistantUi'

/** The empty conversation: what Ask Donetick can do, one tap each. */
const AssistantSuggestions = ({ disabled, onPick }) => {
  const { t } = useTranslation('common')
  const busy = disabled
  const handleChip = onPick
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
      <Box>
        <Typography level='h4' component='h2' sx={{ textWrap: 'balance' }}>
          {t('assistant.emptyTitle')}
        </Typography>
        <Typography level='body-md' textColor='text.secondary' sx={{ mt: 0.5 }}>
          {t('assistant.emptyBody')}
        </Typography>
      </Box>
      <List
        aria-label={t('assistant.suggestions')}
        sx={{
          '--List-gap': '2px',
          '--ListItem-minHeight': '52px',
          '--ListItem-paddingX': '10px',
          '--ListItemDecorator-size': '40px',
          '--List-radius': '12px',
          mx: -1.25,
          p: 0,
        }}
      >
        {CHIPS.map(({ icon: Icon, ...chip }) => (
          <ListItem key={chip.key}>
            <ListItemButton
              disabled={busy}
              onClick={() => handleChip(chip)}
              sx={{ borderRadius: '12px', alignItems: 'center' }}
            >
              <ListItemDecorator>
                <Box
                  sx={{
                    alignItems: 'center',
                    bgcolor: 'background.level1',
                    borderRadius: '10px',
                    color: 'text.secondary',
                    display: 'flex',
                    height: 32,
                    justifyContent: 'center',
                    width: 32,
                  }}
                >
                  <Icon sx={{ fontSize: 18 }} />
                </Box>
              </ListItemDecorator>
              <ListItemContent>
                <Typography level='title-sm'>
                  {t(`assistant.chips.${chip.key}`)}
                </Typography>
                <Typography level='body-xs' textColor='text.tertiary'>
                  {t(`assistant.chipHints.${chip.key}`)}
                </Typography>
              </ListItemContent>
            </ListItemButton>
          </ListItem>
        ))}
      </List>
    </Box>
  )
}

AssistantSuggestions.propTypes = {
  disabled: PropTypes.bool,
  onPick: PropTypes.func.isRequired,
}

export default AssistantSuggestions
