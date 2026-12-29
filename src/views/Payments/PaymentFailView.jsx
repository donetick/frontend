import { Box, Container, Sheet, Typography } from '@mui/joy'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import Logo from '../../Logo'
import {
  isCircleCheckout,
  rememberCircleCheckout,
} from '../../utils/CheckoutReturn'

const PaymentCancelledView = () => {
  const { t } = useTranslation('settings')
  const navigate = useNavigate()
  const fromCircle = isCircleCheckout()

  useEffect(() => {
    const timer = setTimeout(() => {
      rememberCircleCheckout(false)
      navigate(fromCircle ? '/settings/circle?focus=requests' : '/chores', {
        replace: true,
      })
    }, 5000)
    return () => clearTimeout(timer)
  }, [navigate, fromCircle])

  return (
    <Container component='main' maxWidth='xs'>
      <Box
        sx={{
          marginTop: 4,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
        }}
      >
        <Sheet
          sx={{
            mt: 1,
            width: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            padding: 2,
            borderRadius: '8px',
            boxShadow: 'md',
          }}
        >
          <Logo />
          <Typography level='h2' sx={{ mt: 2, mb: 1 }}>
            {t('payment.cancelledTitle')}
          </Typography>
          <Typography level='body-md' sx={{ mb: 2 }}>
            {t(
              fromCircle
                ? 'payment.circleRedirect'
                : 'payment.cancelledRedirect',
            )}
          </Typography>
        </Sheet>
      </Box>
    </Container>
  )
}

export default PaymentCancelledView
