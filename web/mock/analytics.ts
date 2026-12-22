import type { Request, Response } from 'express';
import { buildAnalyticsOverview } from '../src/utils/analyticsOverview';
import { getActivitySourceForAnalytics } from '../src/utils/demoApiRouter';
import { listSmsSendTasks } from '../src/utils/smsSendDetailStore';

/** 开发态 Umi mock：首页概览（与 demoApiRouter 口径一致） */
export default {
  'GET /api/analytics/overview': (req: Request, res: Response) => {
    res.json({
      success: true,
      data: buildAnalyticsOverview(
        String(req.query.centers || ''),
        String(req.query.salesRange || req.query.range || 'month'),
        String(req.query.topRange || req.query.range || 'week'),
        String(req.query.assetRange || 'month'),
        String(req.query.memberCenters || req.query.centers || ''),
        getActivitySourceForAnalytics(),
        String(req.query.activityCreator || ''),
        String(req.query.channelRange || 'month'),
        String(req.query.productRange || 'month'),
      ),
    });
  },
  'GET /api/analytics/sms-send-tasks': (req: Request, res: Response) => {
    res.json(listSmsSendTasks(req.query as Record<string, any>));
  },
};
