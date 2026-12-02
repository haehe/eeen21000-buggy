# EEEN21000 Buggy (Group 52)

我们组的循迹小车项目。仓库里有 STM32 固件、接线表，还有一个用来比较 A、B 两套小车方案的仿真器。

## 仿真器

[在线试跑](https://20.254.34.113/eeen21000/buggy-sim/?scenario=extreme) · [仿真器文件](tools/buggy-sim/)

可以对比两辆车的探头布局、底盘净空和循迹表现，也可以挑一段赛道单独跑。想用同一套硬件比算法，就在「整车回放」里点「用 A 的硬件并排比较算法」。可选原模型 PD、Handbook 比例 P，以及根据 2023/24 Group 48 代码写的循迹预设。 [Group 48 原程序](https://github.com/Amrlxyz/esp-lfr-buggy/tree/e5f88ff091e61738208cddde94bf5245f0a4c1ef)

探头横向响应来自 Sensors Lab 在离地 13.3 mm 和 28.3 mm 时测的数据。两档之间用插值，低于 13.3 mm 的部分用外推。原始数据和计算过程在仿真器的「数据与假设」页。想按实车尺寸试跑，可以在「车型」里选 Group 52 的 [CAD 预设](data/cad/buggy_simulation_params.json)。

「Group 52 转向试验」一次跑 12 组起步条件。点开结果就能跳到最后一次丢线，逐帧查看探头读数和轮速。可导出汇总和逐帧 CSV。 [在线转向试验](https://20.254.34.113/eeen21000/buggy-sim/?view=trials)

要试自己的循迹算法，可以在「自定义算法接口」下载 C/C++ 模板。把逻辑写在 `step` 里，通过 `wheels` 输出左右轮的目标速度（m/s）。第一次编译 C/C++ 时，浏览器需要联网加载 Clang。符合这套接口的 `.wasm` 文件也可以直接导入。

本地试跑时，直接用浏览器打开 `tools/buggy-sim/index.html`。模型测试在仓库根目录运行。

```sh
node --test tools/buggy-sim/model.test.cjs
```

## 实验数据

`data/` 记录了电机表征、底盘拖曳和光电传感器实验。11 月 23 日的 Sensors Lab 工作簿是模拟器探头标定的依据。 [数据目录](data/) · [模型核查与复算](docs/model-audit.md)

## 实车和固件

- 主控用 Nucleo F401RE（STM32F401RET6）。
- ESP 电机驱动板用双极模式，PWM 频率为 20 kHz。
- 两个电机的减速比为 15:1。AEAT-601B 编码器四倍频后，电机轴每转计 1024 次。
- 循迹用六路 TCRT5000，蓝牙用 HM-10，电池监测用 DS2781。

接线时查引脚表。模块怎么分、每轮控制做什么，见架构文档。 [引脚表](docs/pinmap.md) · [固件架构](docs/architecture.md)

固件目前只有模块接口和入口骨架。`main.cpp` 里的 `setup()` 和 `loop()` 是占位。计划在 mbed OS 6 上跑 5 ms 控制循环，用 Keil Studio 构建。构建配置和上车调试还没做。 [固件源码](src/)
