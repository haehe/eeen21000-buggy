# Group 52 实验数据

## Motors Lab

- [电机与拖曳试验工作簿](motors/lab%201%20data.xlsx)记录引线压降、堵转、带载转速及拉力。`Sheet1` 第 116 行开始是拖曳试验，包含静摩擦与滚动阻力的重复测量。
- [DR1 计算用工作簿](motors/lab%201%20data%20%284%29.xlsx)是绘制 DR1 电机表征图时使用的数据版本。
- [提交的 CSV](motors/lab%201%20data%20group52-1.csv)保留提交时的表格内容。带载试验的部分计算列有 `#REF!`，可对照工作簿中的原始读数。

## Sensors Lab

- [11 月 23 日工作簿](sensors/lab%20data%20final.xlsx)记录三种光电器件组合的暗电流、环境光、离地高度、横向位置和 LED 电流测试。每组黑白电压的三次读数都在表中。模拟器用其中的 TCRT5000 数据标定。
- [早期记录](sensors/early-worksheets/)收录 `GroupA.xlsx`、`Group B.xlsx` 和 `tcrt5000.xlsx`。
- [11 月 14 日整理的 CSV](sensors/sensor-final-clean.csv)来自 `example(2).xlsx`。`test` 给出试验类型，`x` 在高度与横移试验中以 mm 计，电压以 V 计，`amp` 为白面和黑面电压之差，`michelson` 为两者之差除以两者之和。

## CAD 与仿真

- [CAD 参数](cad/buggy_simulation_params.json)记录 SolidWorks 总装中的轮距、轮径、外廓和探头坐标。JSON 中 `x` 向右，`y` 向前。
- [模型核查](../docs/model-audit.md)给出 PD 试验结果与复算命令。逐帧结果可在[模拟器](../tools/buggy-sim/index.html)的转向试验页导出。
