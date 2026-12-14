# Mercado y hoja de ruta de SETTA

Actualizado: 14 de diciembre de 2026 (mercado de Quito y año simulado calibrado). Documento vivo: cada vez que se investigue una app o se implemente algo de la lista, se actualiza aquí (ver «Cómo mantener este documento»).

## Objetivo

Vender SETTA como servicio a gimnasios independientes (no cadenas) en Latinoamérica y Norteamérica. El socio registra y entiende su progreso; el gimnasio retiene más socios y demuestra resultados.

## Conclusiones

- **Hay tres familias de producto y ninguna cubre al gimnasio independiente.** Las apps de registro (Hevy, Strong, Fitbod) son para el individuo. Las plataformas de entrenadores (Trainerize, Everfit, TrueCoach) están pensadas para coaching en línea y cobran por cliente en dólares. El software de gestión (EVO, Tecnofit, PushPress, Gymdesk) resuelve cobros, accesos y reservas, y su módulo de entrenamiento es una ficha básica.
- **La cuña de SETTA es ser la capa de rendimiento y retención** que convive con el software de gestión que el gimnasio ya usa. No competir en cobros, accesos ni reservas.
- **El argumento de venta es la retención, no las métricas.** La retención anual media del sector ronda el 66 %: uno de cada tres socios se va cada año. Un panel que le diga al dueño quién está dejando de entrenar vale más que cualquier gráfico.
- **Faltan cimientos antes de vender.** Sin catálogo de ejercicios no hay métricas fiables; sin cuentas de gimnasio y entrenador no hay producto B2B; sin inglés, libras y recuperación de contraseña no hay Norteamérica.
- **Ventajas reales de SETTA hoy:** registro guiado paso a paso, RIR y chequeo de recuperación explicados para principiantes, español nativo y PWA que se instala desde un enlace o un QR en recepción, sin tienda de apps.

## Pilotos en Quito

Hay dos gimnasios de musculación en Quito dispuestos a ofrecer SETTA: uno con unos 3.000 usuarios al mes y otro con unos 6.000. Eso cambia las prioridades: primero español, Ecuador y volumen; el inglés y Norteamérica pasan a la fase 3.

### Cómo se lleva

| Etapa | Dónde | Quién | Qué se comprueba |
| --- | --- | --- | --- |
| 1 (semanas 1 a 4) | Gimnasio de 3.000 | De 100 a 200 socios y de 3 a 5 entrenadores | Que registran y vuelven; qué les estorba. |
| 2 (semanas 5 a 8) | Gimnasio de 3.000 | Todos los socios | Que el panel le sirve al dueño; primeras cifras de adherencia. |
| 3 (desde la semana 9) | Gimnasio de 6.000 | Todos los socios | Que lo aprendido se repite en un gimnasio más grande. |

- **El canal son los entrenadores y la recepción.** El socio entra con un QR en recepción o porque su entrenador se lo pide. Sin ellos la adopción no despega.
- **No se abre a los 9.000 de golpe.** Un fallo ante 150 personas se corrige en un día; ante 9.000, quema el gimnasio.
- **Acuerdo de piloto por escrito.** Gratis de 60 a 90 días a cambio de acceso a los entrenadores, una reunión semanal y permiso para usar las cifras agregadas. Qué pasa con los datos al terminar tiene que quedar dicho.

### Qué se mide

| Medida | Definición | Umbral propuesto |
| --- | --- | --- |
| Activación | Socios invitados que registran una sesión en sus primeros 7 días | 40 % |
| Hábito | Socios activos que registran 2 o más sesiones por semana en la semana 4 | 50 % |
| Retención de uso | Socios activos en la semana 4 sobre los activos en la semana 1 | 50 % |
| Entrenadores | Entrenadores que asignan o revisan al menos una rutina por semana | La mayoría |
| Señal comercial | El dueño acepta pagar al terminar el piloto | Sí o no |

Los umbrales son hipótesis para tener con qué comparar, no cifras del sector.

### Qué hace falta antes de la etapa 1

- **Activar la recuperación de contraseña.** Con miles de usuarios será la primera causa de soporte. El flujo está hecho; falta un dominio propio verificado en Resend y sus dos secretos en Cloudflare, y probar un correo real.
- **Cuentas de gimnasio:** hechas (puntos 1.1 a 1.4). Falta probarlas con el dueño y los entrenadores del primer gimnasio, en un iPhone real.
- **Términos, privacidad y consentimiento** conforme a la ley de protección de datos de Ecuador. Las notas de molestias son datos sensibles. Hay que revisarlo con un abogado.
- **Infraestructura de pago.** El plan gratuito de Cloudflare limita las peticiones diarias y las lecturas de la base; hoy cada archivo estático cuenta como petición. `GET /api/workouts` ya devuelve el historial en páginas de 60 sesiones. El panel del gimnasio lee del orden de 350.000 filas por apertura con 3.000 socios y 1.200 activos en la semana (los récords recorren el último año de quienes entrenaron), así que con el plan gratuito apenas aguanta una docena de aperturas al día. Antes del piloto: plan de pago de Workers y un dominio propio.
- **Confirmar las unidades.** La app solo usa kilos. Si las mancuernas y los discos de estos gimnasios están en libras, hay que añadirlas antes de empezar.
- **Soporte:** un número de WhatsApp y una persona que responda durante el piloto.

## El mercado en cifras

| Dato | Cifra | Fuente y cautela |
| --- | --- | --- |
| Negocios de gimnasio en EE. UU. | 107.878 en 2026, con baja concentración | IBISWorld. Cuenta negocios, no sedes. |
| Negocios de gimnasio en Canadá | 9.710 en 2026 | IBISWorld. |
| Centros de actividad física en Brasil | 62.718 activos en 2025; el informe global 2025 de la HFA da 41.332 | Prensa brasileña. Las dos cifras usan definiciones distintas. |
| Gimnasios en México | Más de 13.000 | Estimación de prensa, sin fuente primaria. |
| Retención anual media | 66,4 % | Informe de benchmarking 2025 de la HFA, citado por terceros. |
| Agregadores corporativos | Wellhub declara unos 47.000 centros asociados; TotalPass, 18.000 en 2024 y líder en México | Cifras de las propias empresas; la de Wellhub no tiene fecha clara. |

No encontré una cifra fiable del porcentaje de gimnasios independientes por país. La baja concentración que describe IBISWorld apunta a que son mayoría, pero es una inferencia.

## Mercado de Quito (base del año simulado y de las metas)

Investigado el 14 de diciembre de 2026. SETTA empieza solo en Quito, donde están los dos pilotos reales.

| Dato | Cifra | Fuente y cautela |
| --- | --- | --- |
| Gimnasios en Quito | Unos 700 antes de la pandemia y unos 400 en 2021 | El Comercio, estimación de un operador, no un censo. |
| Crecimiento | Las licencias de gimnasios se duplicaron entre 2019 y 2024; de enero a mayo de 2025 se dieron 170, frente a 40 en 2019 | Primicias, con datos de la Secretaría de Desarrollo Económico del Municipio. Son licencias, no locales activos. |
| Gimnasios hoy | Unos 800 a 1.000 | Inferencia de las dos filas anteriores. El INEC tiene el dato por CIIU 9311 solo en microdatos. |
| Mercado objetivo de SETTA | 100 / 150 / 220 gimnasios (conservador, base, optimista) | Supuesto: entre 1 de cada 8 y 22 % son independientes de musculación con 1.500 usuarios al mes o más. Está en `setta_market` y se edita en Proyección. |
| Mensualidad de un socio | US$ 20 a 75 en cadenas, unos US$ 45 de promedio; Gold's Gym US$ 65 | Comparadores de precios (cuantomecuesta, Expatistan), sin metodología visible. |
| Fee de SETTA frente a lo que factura el gimnasio | US$ 300 es el 0,2 % de lo que factura un gimnasio de 3.000 socios a US$ 45 | Cálculo propio. |

Software de gestión que ya compite por el presupuesto del dueño en Ecuador (precios publicados): Neox US$ 35–40 al mes, GymFlow US$ 30–200, Gym&i US$ 40–65, GYMCORE US$ 80–120. Ninguno trae rutinas con RIR, Coach ni predicción de abandono, pero el dueño compara el fee de SETTA con esas cifras: se vende como retención, no como software.

Referencias que usan el año simulado y las metas del scorecard:

| Medida | Referencia | Fuente |
| --- | --- | --- |
| Churn mensual de socios de gimnasio | 4 % a 6 % en gimnasios tradicionales; retención anual media 66,4 % | Gymdesk; informe de benchmarking 2025 de la HFA citado por terceros. |
| Churn mensual de clientes de un SaaS para pymes | 3 % a 7 % | CRV y otros informes secundarios. |
| NRR de SaaS para pymes | Mediana cerca de 95 % | Informes secundarios que citan ChartMogul y Benchmarkit. |
| CAC payback de SaaS para pymes | 11 a 18 meses de mediana | Benchmarkit 2025 citado por terceros. |
| Conversión de prueba a pago | 8 % a 18 % sin tarjeta; los pilotos B2B con venta asistida, 30 % a 50 % | Paddle ProfitWell citado por terceros. |

Con esto, el año simulado (`scripts/seed-demo.mjs`) tiene 28 pilotos en Quito, de los que pagan 11 (42 %), 2 cancelaciones (unos 3,8 % al mes) y un único fundador con sueldo de US$ 1.000, la mitad imputada a ventas.

## Qué hace cada competidor

Precios publicados por terceros y consultados el 5 de octubre de 2026. Hay que verificarlos en la web de cada empresa antes de usarlos en una propuesta comercial.

### Apps de registro para el socio

| App | En qué destaca | Qué mide |
| --- | --- | --- |
| Strong | El registro con menos fricción | Lo básico; casi sin análisis ni programación. |
| Hevy | Registro más red social, con un nivel gratuito muy completo | Récords, 1RM estimado, series por grupo muscular. |
| Fitbod | Genera cada sesión con IA | Puntuación de fuerza por grupo muscular, mapa de recuperación, 1RM estimado. |
| JEFIT | Registro más medidas corporales | Tendencia de mejora y recomendación del siguiente paso. |
| Boostcamp | Biblioteca de programas conocidos | Profundidad de seguimiento dentro de un programa. |
| Alpha Progression | Recomendación serie a serie con RIR | Periodización, descargas, casi 800 ejercicios con vídeo. |
| RP Hypertrophy | Volumen autorregulado por mesociclo | Series semanales por músculo; RIR de 3 a 0; ajusta con agujetas, bombeo y articulaciones. |
| JuggernautAI | Preparación antes de cada sesión | Puntuación de 0 a 100 que ajusta carga y volumen del día. |

### Plataformas para entrenadores

| Plataforma | Precio de referencia | Notas |
| --- | --- | --- |
| Hevy Coach | US$25 al mes hasta 10 clientes; US$160 hasta 100; US$700 hasta 1.000 | Usa la app de Hevy para el cliente. |
| ABC Trainerize | Desde US$23 al mes por 5 clientes; Studio Plus US$248 al mes por sede (500 a 1.000 clientes) | Nutrición, pagos, vídeo y app de marca se pagan aparte. |
| TrueCoach | US$26 a US$137 al mes para 5 a 50 clientes | La más simple para coaching uno a uno. |
| Everfit | Gratis hasta 5 clientes; Studio desde US$105 al mes por 50; US$290 por 300 | Automatizaciones, hábitos, retos y tablas de clasificación como extras. |

### Software de gestión

| Software | Región | Precio de referencia | Entrenamiento |
| --- | --- | --- | --- |
| PushPress | Norteamérica | Núcleo gratis o US$159 a US$229 al mes; Train, US$79 más | Entreno del día y marcas, orientado a CrossFit. |
| Wodify | Norteamérica | US$79 a US$179 al mes | Las reseñas lo señalan como el mejor seguimiento y clasificaciones de su categoría. |
| Gymdesk | Norteamérica | US$75 a US$200 al mes | Gestión sencilla; el seguimiento del entrenamiento no es su foco. |
| EVO (ABC Fitness) | LATAM | No publicado | Más de 5.000 gimnasios; app con rutina, reservas, pagos por país y acceso por QR o rostro. |
| Tecnofit | Brasil | R$139 a R$1.129 al mes según alumnos | Ficha de ejercicios, cargas, evaluación física y frecuencia. |
| Trainingym | España y LATAM | No publicado | Más de 1.100 clubes en 21 países; plan personalizado y vídeos. |
| MFit Personal | Brasil | No publicado | Para entrenadores personales: anamnesis, evaluación física, 1.800 vídeos. |

## Patrones

Lo que un socio ya da por hecho en cualquier app seria:

1. Catálogo de ejercicios con el músculo asignado y una imagen o vídeo.
2. Ver «la vez anterior» mientras registra, y un temporizador de descanso.
3. Récords personales y 1RM estimado por ejercicio.
4. Series semanales por grupo muscular.
5. Un gráfico de evolución por ejercicio.
6. Peso corporal y medidas en el tiempo.
7. Programas de varias semanas, no solo sesiones sueltas.

Lo que diferencia:

- **Autorregulación.** Ajustar la sesión según RIR y cómo llega la persona (RP, JuggernautAI, Alpha Progression). SETTA ya tiene la base.
- **Comunidad del gimnasio.** Retos y clasificaciones por constancia (Wodify, Everfit, Hevy).
- **Panel para el dueño.** Adherencia y riesgo de baja. Es donde menos competencia hay.
- **Marca del gimnasio.** Todas las plataformas lo cobran como extra.
- **Evaluación física.** En Brasil y buena parte de LATAM es parte del servicio del gimnasio.
- **Wearables y visión por cámara.** Tendencia fuerte, pero cara y fuera del alcance de una PWA (sin HealthKit ni reloj).

## Dónde está SETTA hoy

Lo que tiene, según el código:

- Registro guiado de un ejercicio a la vez, con pesos decimales, borrador recuperable y edición posterior.
- Temporizador de descanso de 1, 1,5, 2 o 3 minutos, que sigue contando al cambiar de pestaña y avisa al terminar.
- Pesos en kilos o en libras según el perfil; la base guarda kilos y el Coach sube en pasos de libras.
- RIR por serie, explicado para quien no lo conoce.
- Catálogo de 106 ejercicios con alias, grupo muscular y autocompletado; un nombre desconocido sigue valiendo como texto libre.
- Fuerza por ejercicio (1RM estimado, récord y evolución), series semanales por grupo muscular y aviso de récord al guardar.
- Coach por reglas: propone la carga de hoy según el RIR de la última vez, frena si la persona llega con poca energía, recuperación o una molestia, y resume qué atender en la semana.
- Chequeo de energía, recuperación y molestias al repetir una rutina.
- Progreso de RIR por rutina y por ejercicio, racha semanal contra la meta, calendario y agenda.
- PWA con modo sin red, tutorial guiado y perfil de punto de partida.
- Gimnasios con roles de dueño, entrenador y socio. El socio se une con un enlace `?gym=CÓDIGO` o un QR, y antes de confirmar ve qué verá el gimnasio. El dueño cambia roles, renueva el código y edita nombre y color.
- Panel del gimnasio para dueño y entrenadores: socios, quién entrenó, quién cumple su meta, socios en riesgo (10 días o más sin registrar), última sesión de cada uno y récords de la semana. Se calcula en el Worker con consultas agregadas y paginadas; ninguna ruta envía las sesiones de un socio a otra persona.
- Rutinas del gimnasio: el entrenador las arma con el catálogo (series, repeticiones y RIR) y las asigna; el socio las ve arriba en Entrenar y las hace con el editor de siempre. El Coach mantiene las series, repeticiones y RIR del entrenador y solo mueve el peso.
- Marca del gimnasio: su nombre en la cabecera y su color en todos los acentos de la app.

Lo que falta para competir:

- **Sin imagen ni vídeo de cada ejercicio.**
- **El Coach no conversa ni revisa la semana por su cuenta.** Ver «Coach con IA».
- **Sin peso corporal ni medidas en el tiempo**; el perfil guarda un único valor.
- **Solo español y hora de Ecuador.** El idioma (`es-EC`) y la zona horaria (`America/Guayaquil`) están fijos en `public/app.js`.
- **Cuenta incompleta para vender:** hay límite de intentos y la recuperación de contraseña por correo está hecha, pero apagada hasta tener un dominio y los secretos del correo; faltan la verificación de correo, los términos, la política de privacidad y la exportación o borrado de datos.

## Propuesta de producto

**SETTA para gimnasios: la capa de rendimiento y retención del gimnasio independiente.**

- **Socio:** entra con un QR en recepción, registra en segundos y ve su progreso en términos que entiende.
- **Entrenador:** asigna rutinas y ve quién progresa y quién se estanca.
- **Dueño:** ve adherencia semanal, socios en riesgo de baja y resultados que puede enseñar.

Por qué puede funcionar:

- Las plataformas de entrenadores están pensadas para coaching en línea, no para el piso del gimnasio. A partir de 100 clientes cuestan entre US$0,25 y US$1,60 por cliente al mes; con pocos clientes, varios dólares por cliente.
- En LATAM, un software de gestión completo como Tecnofit cuesta de R$139 a R$1.129 al mes. SETTA tiene que ser un complemento barato, no otro sistema que reemplazar.
- La PWA elimina la fricción de la tienda de apps: el alta cabe en un mensaje de WhatsApp.

Hipótesis de precio, sin validar: tarifa plana por gimnasio según socios activos, con un tramo de entrada bajo para LATAM y precios en dólares para Norteamérica.

Riesgos:

- **Nada de esto está validado con dueños de gimnasio.** Hacen falta de tres a cinco conversaciones y un piloto antes de construir la fase 1 entera.
- **Límites de la PWA:** sin Apple Health ni reloj, y en iPhone los avisos push solo llegan con la app instalada. Si un piloto lo exige, hará falta un envoltorio nativo.
- **Datos personales:** LGPD en Brasil, leyes de protección de datos en México, Colombia y Ecuador, y CCPA y PIPEDA en Norteamérica. Las notas de molestias son datos sensibles.
- **Acceso de entrenadores a datos de socios:** hoy toda consulta filtra por `user_id`. Abrirlo a un gimnasio exige una regla de pertenencia explícita y pruebas de aislamiento entre gimnasios.

## Hoja de ruta

### Fase 0: cimientos (sirven también al usuario individual)

| # | Qué | De quién se aprende | Qué toca | Tamaño | Estado |
| --- | --- | --- | --- | --- | --- |
| 0.1 | Catálogo de ejercicios con alias, grupo muscular y autocompletado | Hevy, Alpha Progression | Migración, Worker, editor | Grande | Hecho |
| 0.2 | Métricas del socio: récords, 1RM estimado, series semanales por grupo muscular, gráfico por ejercicio | Hevy, Fitbod | `app.js` | Mediano | Hecho |
| 0.3 | «La vez anterior» al registrar, con la sugerencia del Coach | Strong, Hevy | Editor | Mediano | Hecho |
| 0.4 | Coach por reglas: progresión según RIR y avisos de la semana | Alpha Progression, RP Hypertrophy | `app.js` | Mediano | Hecho |
| 0.5 | Recuperación de contraseña y límite de intentos (falta activar el correo en producción: dominio y secretos de Resend) | Requisito del piloto | Worker, proveedor de correo | Mediano | Hecho, sin activar |
| 0.6 | Historial paginado y plan de pago de Cloudflare | Requisito del piloto | Worker, `app.js` | Mediano | Hecho en parte (falta contratar el plan de pago) |
| 0.7 | Libras como preferencia del perfil (falta confirmar qué usan los gimnasios de Quito) | Requisito del piloto | Perfil, formato | Mediano | Hecho |
| 0.8 | Temporizador de descanso | Strong, Hevy | Editor | Pequeño | Hecho |
| 0.9 | Peso corporal y medidas en el tiempo | JEFIT, Tecnofit | Migración, perfil, progreso | Mediano | Pendiente |

### Fase 1: gimnasio (producto mínimo vendible)

| # | Qué | De quién se aprende | Qué toca | Tamaño | Estado |
| --- | --- | --- | --- | --- | --- |
| 1.1 | Gimnasios, roles (dueño, entrenador, socio) e invitación por enlace o QR | Trainerize, Everfit | Migración, autorización | Grande | Hecho |
| 1.2 | Panel del gimnasio: socios activos, última sesión, adherencia contra la meta, socios en riesgo, récords de la semana | Nadie lo hace bien para independientes | Vista nueva, consultas agregadas | Grande | Hecho |
| 1.3 | Rutinas del gimnasio que el entrenador asigna y el socio ejecuta | Trainerize, EVO | Migración, editor | Grande | Hecho |
| 1.4 | Marca del gimnasio: nombre y color (falta el logo y el manifiesto con la marca) | Todas lo cobran aparte | Tokens de diseño, manifiesto | Mediano | Hecho en parte |
| 1.5 | Términos, privacidad, exportar y borrar mis datos | Requisito legal | Worker, textos | Mediano | Pendiente |

### Fase 2: retención y diferenciación

| # | Qué | De quién se aprende | Tamaño | Estado |
| --- | --- | --- | --- | --- |
| 2.1 | Programas por semanas con progresión y descarga | RP Hypertrophy, Alpha Progression | Grande | Pendiente |
| 2.2 | Retos y clasificación del gimnasio por constancia | Wodify, Everfit | Mediano | Pendiente |
| 2.3 | Informe mensual del socio, compartible por WhatsApp | Hevy (resúmenes), Strava | Mediano | Pendiente |
| 2.4 | Recordatorios por push o correo | Todas | Mediano | Pendiente |
| 2.5 | Evaluación física registrada por el entrenador | Tecnofit, MFit | Mediano | Pendiente |
| 2.6 | Puntuación de preparación diaria que ajusta la sesión | JuggernautAI | Mediano | Pendiente |

### Fase 3: escala

Inglés y zona horaria del dispositivo para Norteamérica, cobro a gimnasios (Stripe en Norteamérica, un procesador local en LATAM), importación de socios desde EVO, Tecnofit o PushPress, portugués y, si los pilotos lo piden, envoltorio nativo para Apple Health y reloj.

### Fuera de alcance por ahora

Visión por cámara y velocidad de barra, nutrición, y todo lo que ya resuelve el software de gestión: reservas, cobros a socios y control de acceso.

## Coach con IA

El objetivo es un agente dentro de la app que haga que cada persona siga progresando. Se construye en dos capas.

**Capa 1: motor de reglas (hecho).** `coachPlan()` decide la carga de hoy y `coachInsights()` resume la semana. Corre en el teléfono, no cuesta nada, funciona sin red y cada decisión se explica en una frase. Es también la fuente de datos de la capa 2.

**Capa 2: agente con un modelo de lenguaje (pendiente).** Un punto nuevo en el Worker llama a la API de Claude con herramientas que leen los datos de esa persona. Hace tres cosas:

- **Revisión semanal.** Cada lunes resume qué mejoró, qué se estancó y propone de uno a tres ajustes que se aplican con un toque.
- **Conversación.** Responde a «¿por qué no subo en press?», «hoy solo tengo 30 minutos» o «me molesta el hombro». Ante dolor o lesión no diagnostica: baja la carga, propone una alternativa y remite a un profesional.
- **Cambios con confirmación.** Puede proponer cambios a la rutina, pero nunca los guarda sin que la persona los acepte. En un gimnasio, el entrenador ve lo que el agente propuso.

Coste estimado por uso, con los precios de Anthropic de septiembre de 2026 y suponiendo unos 3.500 tokens de entrada y 900 de salida por revisión, y dos llamadas por mensaje de conversación. Son estimaciones, no mediciones.

| Modelo | Revisión semanal | Mensaje de conversación | 900 socios activos, revisión semanal |
| --- | --- | --- | --- |
| Claude Opus 5.5 | US$0,026 | US$0,027 | Unos US$100 al mes |
| Claude Sonnet 5.5 | US$0,013 | US$0,013 | Unos US$50 al mes |
| Claude Haiku 4.5 | US$0,007 | US$0,007 | Unos US$25 al mes |

Las revisiones semanales pueden ir por lotes a mitad de precio. La conversación es lo que dispara el gasto, así que lleva un tope diario de mensajes por persona.

Decisiones que faltan:

1. **Cuenta y clave de la API de Anthropic,** guardada como secreto de Cloudflare. No va en el repositorio ni en el chat.
2. **Modelo y presupuesto mensual.** El modelo recomendado por defecto es Claude Opus 5.5; bajar a uno más barato es una decisión de coste.
3. **Consentimiento.** Los datos de entrenamiento salen a un tercero; hay que decirlo en la política de privacidad y pedirlo en la app. No se envía el nombre ni el correo.
4. **Quién lo paga:** incluido en la tarifa del gimnasio o como función de pago para el socio.

## Preguntas abiertas

1. ¿Los equipos de los dos gimnasios están en kilos o en libras?
2. ¿Qué software de gestión usa cada gimnasio? Define si hace falta importar socios.
3. ¿SETTA se vende con su marca o como app de marca del gimnasio?
4. ¿El gimnasio paga por todos sus socios, o el socio paga por funciones avanzadas?

## Fuentes

- Primicias, «¿Negocio de moda? En Quito, el número de gimnasios se está triplicando en 2025»: https://www.primicias.ec/economia/empresas/gimnasios-quito-negocio-moda-pandemia-crecimiento-108592/
- El Comercio, reapertura de gimnasios en Quito: https://www.elcomercio.com/actualidad/quito/planes-pilotos-reapertura-locales-quito/
- Precios de gimnasios en Ecuador: https://cuantomecuesta.com/ec/gimnasio-fitness/ y https://expatistan.com/price/gym/quito/EUR
- Software de gestión en Ecuador: https://www.neoxsistemas.com/ec/neox-gimnasios, https://gymflow.one/, https://www.comparasoftware.ec/gymi, https://gymcore-kaan.com/
- Churn de gimnasios: https://gymdesk.com/blog/gym-retention-rate-benchmarks
- Benchmarks de SaaS: https://www.crv.com/content/saas-churn-rate y https://www.data-mania.com/blog/b2b-saas-benchmarks-2026-annual-report/

Consultadas el 5 de octubre de 2026. Varias comparativas son blogs de los propios competidores y están sesgadas a su favor.

- Hevy Coach, precios: <https://coachway.io/articles/hevy-coach-pricing/>
- Trainerize, TrueCoach y Everfit: <https://www.fitbudd.com/insights/everfit-vs-trainerize-vs-truecoach>, <https://www.quickcoach.fit/trainerize-pricing-2026.html>, <https://www.quickcoach.fit/truecoach-pricing-2026.html>, <https://www.quickcoach.fit/everfit-pricing-2026.html>, <https://capterra.com/p/202837/Everfit/pricing/>
- PushPress, Wodify y Gymdesk: <https://costbench.com/software/gym-management/pushpress/>, <https://www.costbench.com/compare/gymdesk-vs-wodify/>, <https://gymdesk.com/blog/is-pushpress-good-for-gyms>, <https://www.pushpress.com/train>
- EVO, Trainingym, Tecnofit y MFit: <https://abcfitness.com/evo/>, <https://www.comparasoftware.com/evo>, <https://app.dealroom.co/companies/trainingym>, <https://www.getapp.com/all-software/a/tecnofit-1/>, <https://apps.apple.com/BR/app/id1283273690>
- Apps de registro: <https://www.boostcamp.app/best/workout-apps>, <https://alphaprogression.com/en/blog/best-strength-training-apps>, <https://www.jefit.com/blog/best-workout-apps-for-2026-top-7-options-tested-and-reviewed>
- Fitbod, métricas: <https://help.fitbod.me/hc/en-us/articles/35065164178327-How-Fitbod-Tracks-Your-Strength-Gains-with-Real-Time-Metrics-and-Scores>, <https://fitbod.me/blog/fitbod-insights-feature/>
- RP Hypertrophy y JuggernautAI: <https://help.rpstrength.com/hc/en-us/categories/30801297737495>, <https://arvo.guru/resources/methods/rp-training>, <https://help.jtsstrength.com/en/articles/3-how-juggernautai-is-individualized-to-you>, <https://garagegymreviews.com/juggernautai-review>
- Tamaño de mercado: <https://www.ibisworld.com/united-states/number-of-businesses/gym-health-fitness-clubs/1655/>, <https://www.ibisworld.com/canada/number-of-businesses/gym-health-fitness-clubs/1655/>, <https://jornal.usp.br/?p=994758>, <https://www.correio24horas.com.br/brasil/mercado-fitness-cresce-170-em-10-anos-e-academias-apostam-em-acolhimento-para-reter-alunos-0726>, <https://emprendedor.com/el-sector-fitness-se-recupera-y-sera-de-los-mas-rentables-en-mexico/>
- Retención: <https://blog.jericommerce.com/resources/gyms-fitness-studios-retention-statistics>
- Wellhub y TotalPass: <https://neofeed.com.br/negocios/inteligencia-artificial-estados-unidos-e-ipo-a-receita-da-wellhub-para-ganhar-mais-musculatura/es/>
- Tendencias: <https://business.virtuagym.com/blog/fitness-trends/>

## Cómo mantener este documento

- Al analizar una app nueva, añade su fila en «Qué hace cada competidor», su fuente y, si aporta una idea, una fila en la hoja de ruta.
- Al empezar o terminar un punto de la hoja de ruta, cambia su estado (Pendiente, En curso, Hecho) y actualiza «Dónde está SETTA hoy».
- Cambia la fecha de «Actualizado» y anota la entrada en el registro.

## Registro de cambios

- 19 nov 2026 (historial paginado): hecho el historial del 0.6. `GET /api/workouts` devolvía todo y armaba una consulta con un parámetro por sesión; D1 admite 100, así que un socio con más de 100 sesiones veía la pantalla de acceso cada vez que abría la app. Ahora va en páginas de 60, con las mejores marcas de lo no cargado para no anunciar récords falsos. Falta contratar el plan de pago de Workers.
- 5 oct 2026: primera versión. Tres familias de competidores, cifras de mercado, inventario de SETTA y hoja de ruta en cuatro fases.
- 6 oct 2026 (recuperación de contraseña): hecho el resto del 0.5 con Resend como proveedor (migración 0009). Queda apagado en producción hasta que haya un dominio verificado y los secretos `RESEND_API_KEY` y `MAIL_FROM`; nunca se ha enviado un correo real. Las pantallas no están en Figma porque el conector agotó sus llamadas del mes.
- 6 oct 2026 (fase 0): hechos el 0.8 (temporizador de descanso) y el 0.7 (libras, migración 0007), y el límite de intentos del 0.5 (migración 0008). La recuperación de contraseña espera a elegir un proveedor de correo. El 0.6 queda para rediseñarlo con el plan de pago de Cloudflare.
- 6 oct 2026 (gimnasios): hechos los puntos 1.1 a 1.3 y el nombre y color del 1.4. Migraciones 0005 (gimnasios y miembros) y 0006 (rutinas). Falta el logo del gimnasio, probarlo en un iPhone y en la PWA instalada, y validarlo con el dueño y los entrenadores del primer piloto.
- 6 oct 2026: plan de pilotos en Quito (dos gimnasios de musculación, 3.000 y 6.000 usuarios). Hechos los puntos 0.1 a 0.4: catálogo, métricas, «la vez anterior» y Coach por reglas. Diseño y costes del Coach con IA. El inglés pasa a la fase 3.
