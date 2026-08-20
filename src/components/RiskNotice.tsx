/**
 * 风险提示模块：首页显著位置展示精简版，设置页展示详细版。
 * 主文案为项目硬性要求，逐字展示（见 lib/constants.ts 的 RISK_TEXT）。
 */
import { RISK_TEXT } from '@/lib/constants'

export default function RiskNotice({ detailed = false }: { detailed?: boolean }) {
  return (
    <div className="notice notice-warn" role="alert">
      <span className="notice-ico">⚠️</span>
      <div className="notice-body">
        <p className="notice-text">{RISK_TEXT}</p>
        {detailed && (
          <ul className="notice-list">
            <li>页面被切到后台 / 手机息屏 / 浏览器进程被系统杀掉后，定时器停止，闹钟不会响。</li>
            <li>睡觉时请让本站保持在前台、屏幕亮起（可在设置中开启"屏幕常亮"）并插好电源。</li>
            <li>务必同时设置系统原生闹钟作为主闹钟，本应用仅作备用。</li>
            <li>AI 识别依赖画面质量：夜间请先开灯，否则拍照比对 / 物体识别会失败。</li>
            <li>全部图像仅在本机浏览器内处理，不上传到任何服务器。</li>
          </ul>
        )}
      </div>
    </div>
  )
}
