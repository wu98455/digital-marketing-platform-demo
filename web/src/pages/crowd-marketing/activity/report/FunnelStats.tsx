import { QuestionCircleOutlined } from '@ant-design/icons';
import { Tooltip } from 'antd';
import React, { Fragment } from 'react';
import './FunnelStats.less';

/** 链路中的一个矩形节点：value 为 null 表示该口径无法统计，显示 -- */
export type FlowStage = {
  key: string;
  label: string;
  tip?: string;
  value: number | null;
  money?: boolean;
  /** 下钻标识，与页面明细筛选对应 */
  preset?: string;
  /** 与上一级的比率名（如「访问率」），第一个节点不需要 */
  rateLabel?: string;
  /** 与上一级比率的口径说明 */
  rateTip?: string;
  /** 并列分支中的最终结果（蓝色收尾），如「转化人数」 */
  end?: boolean;
};

type FlowMetric = {
  label: string;
  tip?: string;
  value: number | null;
  money?: boolean;
  preset?: string;
};

type FlowStatsProps = {
  stages: FlowStage[];
  /** 与最后一级并列的分支（如访问之后的参与 / 转化），每条分支各占一根箭头 */
  branches?: FlowStage[];
  /** 不占层级、跟在链路右侧的汇总（流失总人数） */
  extras?: FlowMetric[];
  onJump?: (preset: string) => void;
};

function formatValue(value: number, money?: boolean) {
  if (!money) return Number(value).toLocaleString('zh-CN');
  if (Math.abs(value) >= 100000) {
    return `¥${Number((value / 10000).toFixed(1))}万`;
  }
  return `¥${Number(value).toLocaleString('zh-CN')}`;
}

/** 相邻两级转换率：本级 ÷ 上一级，分母缺失或为 0 时无法计算 */
function rateOf(prev: number | null, curr: number | null): number | null {
  if (prev == null || curr == null || prev <= 0 || curr < 0) return null;
  return (curr / prev) * 100;
}

function formatRate(value: number | null) {
  if (value == null) return '--';
  if (value > 0 && value < 0.1) return '<0.1%';
  if (value >= 99.95) return '100%';
  return `${value.toFixed(1)}%`;
}

const FunnelStats: React.FC<FlowStatsProps> = ({ stages, branches = [], extras = [], onJump }) => {
  const rates = stages.map((stage, index) =>
    index === 0 ? null : rateOf(stages[index - 1].value, stage.value),
  );
  const branchPrev = stages.length ? stages[stages.length - 1].value : null;
  const branchRates = branches.map((stage) => rateOf(branchPrev, stage.value));
  const validRates = [...rates, ...branchRates].filter((rate): rate is number => rate != null);
  /** 链路流失最大点：转化率最低的一级标橙 */
  const lowestRate = validRates.length > 1 ? Math.min(...validRates) : null;
  const isLowest = (rate: number | null) =>
    rate != null && lowestRate != null && Math.abs(rate - lowestRate) < 1e-9;

  const nodeBlock = (stage: FlowStage, end: boolean, stretch = false) => {
    const muted = stage.value === null;
    const jumpable = Boolean(!muted && stage.preset && onJump);
    const nodeClass = [
      'funnel-node',
      stage.key === stages[0]?.key ? 'funnel-node--base' : '',
      end ? 'funnel-node--end' : '',
      stretch ? 'funnel-node--fork' : '',
      muted ? 'funnel-node--muted' : '',
      jumpable ? 'funnel-node--jump' : '',
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <div
        className={nodeClass}
        role={jumpable ? 'button' : undefined}
        tabIndex={jumpable ? 0 : undefined}
        onClick={jumpable ? () => onJump?.(stage.preset as string) : undefined}
        onKeyDown={
          jumpable
            ? (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onJump?.(stage.preset as string);
                }
              }
            : undefined
        }
      >
        <span className="funnel-node__label">
          {stage.label}
          {stage.tip ? (
            <Tooltip title={stage.tip}>
              <QuestionCircleOutlined className="funnel-node__tip" />
            </Tooltip>
          ) : null}
        </span>
        <span className="funnel-node__value">
          {muted ? '--' : formatValue(Number(stage.value), stage.money)}
        </span>
      </div>
    );
  };

  /** 箭头：上方比率名 + 百分比，下方流失人数 */
  const arrowBlock = (stage: FlowStage, rate: number | null, prevValue: number | null) => {
    const loss =
      prevValue != null && stage.value != null
        ? Math.max(0, Number(prevValue) - Number(stage.value))
        : null;
    return (
      <div className="funnel-arrow">
        <div className="funnel-arrow__text">
          <span className="funnel-arrow__label">
            {stage.rateLabel}
            {stage.rateTip ? (
              <Tooltip title={stage.rateTip}>
                <QuestionCircleOutlined className="funnel-arrow__tip" />
              </Tooltip>
            ) : null}
          </span>
          <span className={`funnel-arrow__rate${isLowest(rate) ? ' funnel-arrow__rate--low' : ''}`}>
            {formatRate(rate)}
          </span>
        </div>
        <div className="funnel-arrow__line">
          <span className="funnel-arrow__bar" />
          <span className="funnel-arrow__head" />
        </div>
        <div className="funnel-arrow__loss">
          {loss == null ? '流失 --' : `流失 ${formatValue(loss)} 人`}
        </div>
      </div>
    );
  };

  return (
    <div>
      <div className="funnel-scroll">
        <div className="funnel-flow">
          {stages.map((stage, index) => (
            <Fragment key={stage.key}>
              {index > 0 ? arrowBlock(stage, rates[index], stages[index - 1].value) : null}
              {nodeBlock(stage, branches.length === 0 && index === stages.length - 1, branches.length > 0 && index === stages.length - 1)}
            </Fragment>
          ))}

          {branches.length ? (
            <div className="funnel-fork">
              {branches.map((stage, index) => (
                <div className="funnel-fork__row" key={stage.key}>
                  {arrowBlock(stage, branchRates[index], branchPrev)}
                  {nodeBlock(stage, Boolean(stage.end))}
                </div>
              ))}
            </div>
          ) : null}

          {extras.length ? (
            <div className="funnel-extras">
              {extras.map((item) => {
                const muted = item.value === null;
                const jumpable = Boolean(!muted && item.preset && onJump);
                return (
                  <div
                    key={item.label}
                    className={[
                      'funnel-extra',
                      muted ? 'funnel-extra--muted' : '',
                      jumpable ? 'funnel-extra--jump' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    role={jumpable ? 'button' : undefined}
                    tabIndex={jumpable ? 0 : undefined}
                    onClick={jumpable ? () => onJump?.(item.preset as string) : undefined}
                    onKeyDown={
                      jumpable
                        ? (event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              onJump?.(item.preset as string);
                            }
                          }
                        : undefined
                    }
                  >
                    <span className="funnel-extra__label">
                      {item.label}
                      {item.tip ? (
                        <Tooltip title={item.tip}>
                          <QuestionCircleOutlined className="funnel-extra__tip" />
                        </Tooltip>
                      ) : null}
                    </span>
                    <span className="funnel-extra__value">
                      {muted ? '--' : formatValue(Number(item.value), item.money)}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

export default FunnelStats;
