import { FiberManualRecord } from '@mui/icons-material'
import { Box, Chip, List, ListItem, Stack, Typography } from '@mui/joy'
import PropTypes from 'prop-types'

const WhatsNewContent = ({ releases }) => (
  <Stack spacing={2.5}>
    {releases.map(release => (
      <Box component='section' key={release.version}>
        <Stack
          direction='row'
          spacing={1}
          useFlexGap
          flexWrap='wrap'
          alignItems='center'
          sx={{ mb: 0.75 }}
        >
          <Typography level='title-md'>
            {release.title || `Donetick ${release.version}`}
          </Typography>
          <Chip size='sm' variant='soft' color='primary'>
            v{release.version}
          </Chip>
          {release.publishedAt && (
            <Typography level='body-xs' textColor='text.tertiary'>
              {release.publishedAt}
            </Typography>
          )}
        </Stack>
        {release.summary && (
          <Typography level='body-sm' textColor='text.secondary'>
            {release.summary}
          </Typography>
        )}
        {release.highlights?.length > 0 && (
          <List size='sm' sx={{ mt: 0.75, '--ListItem-paddingY': '3px' }}>
            {release.highlights.map((highlight, index) => (
              <ListItem
                key={`${release.version}-${index}`}
                startAction={
                  <FiberManualRecord
                    sx={{ fontSize: 8, color: 'primary.500', mt: 0.9 }}
                  />
                }
              >
                <Typography level='body-sm'>{highlight.text}</Typography>
              </ListItem>
            ))}
          </List>
        )}
      </Box>
    ))}
  </Stack>
)

WhatsNewContent.propTypes = {
  releases: PropTypes.arrayOf(
    PropTypes.shape({
      version: PropTypes.string.isRequired,
      title: PropTypes.string,
      publishedAt: PropTypes.string,
      summary: PropTypes.string,
      highlights: PropTypes.arrayOf(
        PropTypes.shape({ text: PropTypes.string.isRequired }),
      ),
    }),
  ).isRequired,
}

export default WhatsNewContent
