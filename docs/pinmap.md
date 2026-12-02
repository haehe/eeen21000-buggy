# Pin map

Nucleo F401RE（STM32F401RET6）。

| 信号 | 引脚 | 外设 |
| --- | --- | --- |
| Bipolar 1 | PC_6 | GPIO 输出，固定 1 |
| PWM 1 | PA_8 | TIM1_CH1，20 kHz |
| Bipolar 2 | PC_7 | GPIO 输出，固定 1 |
| PWM 2 | PA_9 | TIM1_CH2，20 kHz |
| Enable | PC_8 | GPIO 输出，默认 0，运行 1，故障 0 |
| MicroLan | PC_12 | 1-Wire |
| Analog A+ | PC_4 | ADC1_IN14，经差分放大 |
| Analog B+ | PB_1 | ADC1_IN9，经差分放大 |
| 编码器左 A/B | PA_0 / PA_1 | TIM2，编码器模式 X4，32 位 |
| 编码器右 A/B | PA_6 / PA_7 | TIM5，编码器模式 X4，16 位 |
| S1 | PA_4 | ADC1_IN4 |
| S2 | PB_0 | ADC1_IN8 |
| S3 | PC_0 | ADC1_IN10 |
| S4 | PC_1 | ADC1_IN11 |
| S5 | PC_2 | ADC1_IN12 |
| S6 | PC_3 | ADC1_IN13 |
| LED CTRL1 | PB_13 | GPIO 输出，ULN2003A（U2–U5） |
| LED CTRL2 | PB_14 | GPIO 输出，ULN2003A（U1、U6） |
| HM-10 RXD | PB_6 | USART1_TX，9600 8N1 |
| HM-10 TXD | PB_7 | USART1_RX |
| MPU-6050 SCL | PB_8 | I2C1_SCL（预留） |
| MPU-6050 SDA | PB_9 | I2C1_SDA（预留） |
| 调试 TX | PA_2 | USART2_TX |
| 调试 RX | PA_3 | USART2_RX |

TIM1 的 PWM 频率为 20 kHz，ARR 为 4199，共 4200 级占空比。双极模式下，PWM 占空比控制电机方向与驱动量。

PA_0、PA_1 同时是 ADC1_IN0、IN1，PA_6、PA_7 同时是 ADC1_IN6、IN7，都被编码器定时器占用。PC_6、PC_7、PC_8 是 TIM3_CH1、CH2、CH3，PB_0、PB_1 是 TIM3_CH3、CH4。PB_6、PB_7 是 I2C1 和 TIM4_CH1、CH2。PA_9 是 USART1_TX。

定时器分配：TIM1 做 PWM，TIM2 和 TIM3 做编码器，TIM5 给 mbed 的 tick，TIM4 备用。TIM5 分配尚待 mbed 目标配置确认。

ADC1 分配给六路循迹信号与两路电流检测信号。电流检测的差分放大电路仍待硬件确认。
