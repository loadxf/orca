import { lazy } from 'react'

export const MobileProviderApprovalReview = lazy(async () => ({
  default: (await import('./MobileApprovalReview')).MobileProviderApprovalReview
}))

export const MobileWorkerApprovalReview = lazy(async () => ({
  default: (await import('./MobileApprovalReview')).MobileWorkerApprovalReview
}))
