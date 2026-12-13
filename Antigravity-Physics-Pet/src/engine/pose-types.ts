import type { Expression, MotionName } from '../skin/types';

/** 单个部件的局部变换（格子单位），缩放以部件中心为锚 */
export interface PartPose {
  dx: number;
  dy: number;
  sx: number;
  sy: number;
  /** 绕部件关节（pivot）转多少（弧度，顺时针）；没有关节的部件总是 0 */
  rot: number;
}

/**
 * 道具（电脑、金币、腮红……）：一块纯色矩形，格子坐标，和部件 rect 同一坐标系。
 * 画在所有部件上面；torso=true 的跟着躯干一起缩放平移。
 */
export interface Prop {
  x: number;
  y: number;
  w: number;
  h: number;
  rgba: number;
  torso?: boolean;
  /** 平滑画风下画成柔边的椭圆（腮红） */
  soft?: boolean;
}

/** 躯干（身体+眼睛+手臂）整体变换，以身体底边中点为锚 */
export interface Pose {
  torso: PartPose;
  parts: PartPose[];
  props: Prop[];
  /** 现在该是什么表情（有表情图的皮肤才看得出来） */
  face: Expression;
  /** 完整立绘的待机眼睑，跟随原来的待机姿态。 */
  blink?: boolean;
  /** 拟人类可用原画动作代替部件拼接；仍受同一套物理变换控制。 */
  motion?: MotionName;
  motionTime?: number;
  /** 钻地动作时把接触面以下的像素裁掉（在窗口标题栏上也不会穿帮漏到窗口里） */
  clipFloor?: boolean;
}
