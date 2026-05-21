# 汉文古籍版式描述规范

# The format description for Chinese ancient books

2023-09-09 发布 

2023-12-09 实施 

# 目次

# 前言 III

1 范围 …… 1 

2 规范性引用文件 1 

3 术语和定义 …… 1 

4 基本原则 2 

4.1 客观描述 …… 2 

4.2 描述唯一 2 

4.3 易实现 …… 2 

4.4 可扩展 2 

# 5 汉文古籍版式描述 2

5.1 概述 …… 2 

5.2 基于 XML 的版式描述 …… 3 

# 前言

本文件按照 GB/T 1.1—2020《标准化工作导则 第1部分: 标准化文件的结构和起草规则》的规定起草。 

请注意本文件的某些内容可能涉及专利。本文件的发布机构不承担识别专利的责任。 

本文件由中华人民共和国文化和旅游部提出。 

本文件由全国图书馆标准化技术委员会（SAC/TC 389）归口。 

本文件起草单位：国家图书馆、天津图书馆、北京汉王数字科技有限公司。 

本文件主要起草人：肖禹、陈红彦、张毅、董馥荣、李志峰、胡艳杰、白帆、王昭、杜立功、赵依澍、周升川、潘慧敏、谢冬荣、萨仁高娃、李国庆、江世盛、刘正珍、王晓健、王战波。 

# 汉文古籍版式描述规范

# 1 范围

本文件对汉文古籍版式描述进行了规范,给出了版式描述的规范性要求。 

本文件适用于对汉文古籍文本化加工结果的描述。 

# 2 规范性引用文件

下列文件中的内容通过文中的规范性引用而构成本文件必不可少的条款。其中，注日期的引用文件，仅该日期对应的版本适用于本文件；不注日期的引用文件，其最新版本（包括所有的修改单）适用于本文件。 

GB/T 3792—2021 信息与文献 资源描述 

GB/T 4894—2009 信息与文献 术语 

GB/T 18793—2002 信息技术 可扩展置标语言（XML）1.0 

GB/T 21712—2008 古籍修复技术规范与质量要求 

GB/T 31219.2—2014 图书馆馆藏资源数字化加工规范 第2部分: 文本资源 

# 3 术语和定义

下列术语和定义适用于本文件。 

3.1 

# 古籍 ancient books

1911 年以前（含 1911 年）在中国书写或印刷的书籍。 

[来源: GB/T 3792—2021,3.18] 

3.2 

# 书叶 page

按文稿顺序排列的书写、印制的单张纸叶。 

[来源: GB/T 21712—2008,2.9] 

3.3 

# 版框 a rectangular frame into which pages engraving

书叶（3.2）正面图文四边的围栏，一般指印刷的书。 

[来源: GB/T 21712—2008,2.10] 

3.4 

# 版心 middle of page

书叶（3.2）左右对折的正中、在折叶时取作中缝标准的条状行格。雕版印刷的书籍版心通常印有书名、卷次、叶码，有的还印有一版文字总数、刊刻机构以及刻工姓氏等。 

[来源: GB/T 21712—2008,2.11] 

3.5 

# 版式 format

汉文古籍的版面格式。 

# 3.6

# 版式 XML 文件 format XML file

符合 GB/T 18793—2002 要求, 对具有同一样式的书叶（3.2）共同拥有的版式（3.5）特点进行描述的 XML 文件。 

# 3.7

# 文本 text

以字符、符号、词、短语、段落、句子、表格或者其他字符排列形成的数据，用于表达意义，其解释基本上取决于读者对于某种自然语言或者人工语言的知识。 

[来源: GB/T 4894—2009, 4.1.1.2.4] 

# 3.8

# 图像 image

用各种观测系统以不同形式和手段观测客观世界而获得的,可以直接或间接作用于人眼进而产生视知觉的实体。 

[来源: GB/T 31219.2—2014,3.3] 

# 4 基本原则

# 4.1 客观描述

对汉文古籍版式特点、文本内容和位置、插图大小和位置等内容的描述客观准确。 

有无版框、四周单边、四周双边、左右双边、大小字等。 

# 4.2 描述唯一

每个书叶描述方式唯一,且每个描述数据解释方式唯一,没有歧义。拥有统一版式的多个书叶,版式相关数据描述方式唯一,包括版框位置、版心位置、文本行数、每行文字数、文字大小等。 

# 4.3 易实现

版式描述形式简单,使 XML 文件容易加工和解释,利于汉文古籍文本后续更深层次加工使用。 

# 4.4 可扩展

可对 XML 进行扩展以适应更多的汉文古籍样式,例如新的字符修饰样式等。扩展部分是新增加的内容,不使用已有的内容代替,不与已有内容发生逻辑冲突。 

# 5 汉文古籍版式描述

# 5.1 概述

汉文古籍版式描述存放目录可分为3个层级：第一层级为书文件夹；第二层级为卷册文件夹；第三层级为书叶XML文件夹、书叶图像文件夹及抠图文件夹。其中，书文件夹和卷册文件夹的命名可自定义，书叶XML文件夹名称应为“XML”，书叶图像文件夹名称应为“Image”，抠图文件夹名称应为“Cutout”。存放目录结构见图1: 

![](images/e74f082a06cc03058fb2b12da1550662231d7b2b94faf7fb50e95863edecc2e6.jpg)



注：白色背景的为文件夹，灰色背景的为文件。


图 1 汉文古籍版式描述数据存储目录结构示意图 

汉文古籍版式描述存放目录中内容应符合以下要求: 

a）书文件夹存放一部书的所有数据。书文件夹下包括一个书XML文件和一个或者多个卷册文件夹。 

b）卷册文件夹包括一个卷册 XML 文件、一个版式 XML 文件、一个 XML 文件夹、一个 Image 文件夹和一个 Cutout 文件夹。 

c）卷册 XML 文件描述卷册包含的书叶和书叶的顺序。 

d）版式 XML 文件描述卷册的版式信息。 

e）XML 文件夹存放卷册中的书叶 XML 文件。 

f）Image 文件夹存放卷册中的书叶原始图像。 

g）Cutout 文件夹存放卷册中的所有插图和集外字、模糊字的抠图。 

h）汉文古籍版式描述数据保存在版式 XML 和书叶 XML 中。 

# 5.2 基于 XML 的版式描述

# 5.2.1 版式 XML 文件

版式 XML 文件用来统一描述卷册中书叶的版式信息,有助于书叶样式严格统一,其命名规则为: Format.xml,版式 XML 文件的标签及其属性见表 1: 


表 1 版式 XML 文件标签


<table><tr><td rowspan="2">XML 标签名</td><td rowspan="2">注解</td><td rowspan="2">说明</td><td colspan="3">属性</td><td rowspan="2">样例</td></tr><tr><td>属性名称</td><td>注解</td><td>说明</td></tr><tr><td rowspan="2">xml</td><td rowspan="2">文档类型定义</td><td rowspan="2">定义文档版本编码</td><td>version</td><td>版本</td><td>XML 文件的版本</td><td rowspan="2">&lt;?xml version="1.0" encoding="utf-8"?&gt;</td></tr><tr><td>encoding</td><td>编码</td><td>文字编码</td></tr><tr><td>root</td><td>根节点</td><td>根节点</td><td>version</td><td>版本</td><td>版式 XML 文件的版本</td><td></td></tr><tr><td>formats</td><td>版式列表</td><td>定义一组版式</td><td>无</td><td>无</td><td>无</td><td></td></tr><tr><td rowspan="5">format</td><td rowspan="5">版式</td><td rowspan="5">formats的子节点,定义一种版式</td><td>name</td><td>版式的名称</td><td>用户对版式的命名</td><td rowspan="5"></td></tr><tr><td>dpi</td><td>版式的基准DPI</td><td>根据版式的基准DPI,可将版式中的像素值转换为毫米、厘米等物理长度值</td></tr><tr><td>page_width</td><td>版式的书叶宽</td><td>版式书叶宽度的像素值</td></tr><tr><td>page_height</td><td>版式的书叶高</td><td>版式书叶高度的像素值</td></tr><tr><td>page_frame</td><td>版式的书叶版框位置</td><td>版式书叶版框的像素位置,以“,”分隔开的4个数值,依次代表左上右下的像素值</td></tr><tr><td rowspan="2">using_page</td><td rowspan="2">版式作用于哪些书叶</td><td rowspan="2">确定哪些书叶使用该版式</td><td>page_id_range</td><td>书叶id范围</td><td>使用该版式的书叶id的范围,连续的书叶id使用“-”连接起始和结束叶的id值,不连续时使用“,”连接</td><td rowspan="2"></td></tr><tr><td>odd_even</td><td>奇偶性</td><td>0:所有叶码1:奇数叶码2:偶数叶吗</td></tr><tr><td>text_formats</td><td>文本版式列表</td><td>定义一组文本版式</td><td>无</td><td>无</td><td>无</td><td></td></tr><tr><td rowspan="5">text_format</td><td rowspan="5">文本版式</td><td rowspan="5">text_formats的子节点,定义一个文本版式</td><td>region</td><td>文本的区域位置</td><td>文本的矩形区域位置,属性值为矩形的左上右下4边的像素值以符号“,”连接</td><td rowspan="5"></td></tr><tr><td>font_id</td><td>字体ID</td><td>字体列表中的一个字体ID</td></tr><tr><td>para_style_id</td><td>段落样式ID</td><td>段落样式列表中的一个段落样式ID</td></tr><tr><td>alignment</td><td>对齐方式</td><td>0:头部对齐(横排左对齐,竖排上对齐)1:居中对齐2:尾部对齐(横排右对齐,竖排下对齐)</td></tr><tr><td>direction</td><td>文字方向</td><td>0:横排1:竖排</td></tr><tr><td>images</td><td>图像列表</td><td>定义一组图像</td><td>无</td><td>无</td><td>无</td><td></td></tr><tr><td rowspan="2">image</td><td rowspan="2">图像</td><td rowspan="2">images的子节点,定义一个图像</td><td>name</td><td>版式图像的文件名</td><td>版式所需图像的文件名,图像存放于Cutout文件夹中</td><td rowspan="2"></td></tr><tr><td>region</td><td>图像的区域位置</td><td>图像的矩形区域位置,属性值为矩形的左上右下4边的像素值以符号“,”连接</td></tr><tr><td>lines</td><td>线段列表</td><td>定义一组线段</td><td>无</td><td>无</td><td>无</td><td></td></tr><tr><td rowspan="3">line</td><td rowspan="3">线段</td><td rowspan="3">lines的子节点,定义一条线段</td><td>start_point</td><td>起始点</td><td>起始点坐标的像素值</td><td rowspan="3"></td></tr><tr><td>end_point</td><td>结束点</td><td>结束点坐标的像素值</td></tr><tr><td>weight</td><td>线宽</td><td>像素数线宽</td></tr><tr><td>rectangles</td><td>矩形框列表</td><td>定义一组矩形框</td><td>无</td><td>无</td><td>无</td><td></td></tr><tr><td rowspan="2">rectangle</td><td rowspan="2">矩形框</td><td rowspan="2">rectangles子节点,定义一个矩形框</td><td>region</td><td>矩形框的区域位置</td><td>属性值为矩形框的左上右下4边的像素值以符号“,”连接</td><td rowspan="2"></td></tr><tr><td>weight</td><td>线宽</td><td>像素数线宽</td></tr><tr><td rowspan="8">box_and_line</td><td rowspan="8">边框栏线信息</td><td rowspan="8">节点信息为空时,表示无边框栏线</td><td>middle_area_width</td><td>版心宽度</td><td>像素数</td><td rowspan="8"></td></tr><tr><td>box_space</td><td>内外边框距离的像素数</td><td>内外边框距离,用“,”分隔的4个值依次表示左上右下4个方向上内外框线之间的距离,如果为0则表示没有内框线</td></tr><tr><td>left_column_num</td><td>版心左侧行数</td><td>版心左侧行数</td></tr><tr><td>right_column_num</td><td>版心右侧行数</td><td>版心右侧行数</td></tr><tr><td>show_column_line</td><td>是否显示栏线</td><td>从右向左按顺序描述,用“,”分隔0:不显示1:显示允许值为空字符串,值为空时显示所有栏线</td></tr><tr><td>column_line_weight</td><td>栏线宽</td><td>栏线像素宽度</td></tr><tr><td>out_box_weight</td><td>外边框宽</td><td>外边框像素宽度</td></tr><tr><td>inner_box_weight</td><td>内边框宽</td><td>内边框像素宽度</td></tr><tr><td>fonts</td><td>字体列表</td><td>定义一组字体</td><td>无</td><td>无</td><td>无</td><td></td></tr><tr><td rowspan="7">font</td><td rowspan="7">字体</td><td rowspan="7">fonts的子节点,定义一种字体</td><td>id</td><td>字体ID</td><td>id值从1开始且唯一,用于区分字体,在使用该字体的地方引用此id值</td><td rowspan="7"></td></tr><tr><td>name</td><td>字体的名称</td><td>用户对字体的命名</td></tr><tr><td>face</td><td>字体类型</td><td>字体在字体文件中的名称,加字符“@”表示竖排</td></tr><tr><td>size</td><td>字号</td><td>字体大小,以像素为单词,也是字体的高度值</td></tr><tr><td>width_stretch_ratio</td><td>字体宽度缩放比例</td><td>字体宽=size*width_stretch_ratio</td></tr><tr><td>char_space</td><td>字间距</td><td>字与前一字之间的像素距离</td></tr><tr><td>location_type</td><td>位置类型</td><td>0:字位于版框内1:字位于版框外如果处于上文定义的版框区域以外,则不用来进行高起计算</td></tr><tr><td>font</td><td>字体</td><td>fonts 的子节点,定义一种字体</td><td>style</td><td>字体风格</td><td>0: 正常1: 加粗2: 斜体4: 加下划线8: 阳文16: 阴文风格可以叠加,如值为1+2+4,表示文字加粗、斜体,并且加下划线</td><td></td></tr><tr><td>para_styles</td><td>段落样式列表</td><td>定义一组段落样式</td><td>无</td><td>无</td><td>无</td><td></td></tr><tr><td rowspan="5">para_style</td><td rowspan="5">段落样式</td><td rowspan="5">para_styles的子节点,定义一种段落样式</td><td>id</td><td>段落样式ID</td><td>id 值从 1 开始且唯一,用于区分段落样式,在使用该段落样式的地方引用此 id 值</td><td rowspan="5"></td></tr><tr><td>name</td><td>段落样式的名称</td><td>用户对段落样式的命名</td></tr><tr><td>line_space</td><td>行间距</td><td>行与前一行之间的像素距离</td></tr><tr><td>head_space</td><td>首字距版框位置</td><td>像素数,计算高起边框时用到</td></tr><tr><td>tail_space</td><td>尾字距版框位置</td><td>像素数</td></tr></table>

# 5.2.2 书叶 XML 文件

书叶 XML 文件用来描述汉文古籍每一个书叶的具体信息,具体 XML 标签和属性见表 2: 


表 2 书叶 XML 文件标签


<table><tr><td rowspan="2">XML 标签名</td><td rowspan="2">注解</td><td rowspan="2">说明</td><td colspan="3">属性</td><td rowspan="2">样例</td></tr><tr><td>属性名称</td><td>注解</td><td>说明</td></tr><tr><td rowspan="2">xml</td><td rowspan="2">文档类型定义</td><td rowspan="2">定义文档版本编码</td><td>version</td><td>版本</td><td>XML 文件的版本</td><td rowspan="2">&lt;?xml version="1.0" encoding="utf-8"?&gt;</td></tr><tr><td>encoding</td><td>编码</td><td>文字编码</td></tr><tr><td>root</td><td>根节点</td><td>根节点</td><td>version</td><td>版本</td><td>书叶 XML 文件的版本</td><td></td></tr><tr><td rowspan="2">page</td><td rowspan="2">书叶</td><td rowspan="2">描述书叶内容</td><td>page_id</td><td>书叶的 id 号</td><td>书叶的 id 号,从 1 开始并且在全书中具有唯一性</td><td rowspan="2"></td></tr><tr><td>dpi</td><td>书叶的基准 DPI</td><td>根据书叶的基准 DPI,可将书叶中的像素值转换为毫米、厘米等物理长度值</td></tr><tr><td rowspan="4">page</td><td rowspan="4">书叶</td><td rowspan="4">描述书叶内容</td><td>page_width</td><td>书叶宽</td><td>书叶宽度的像素值</td><td rowspan="4"></td></tr><tr><td>page_height</td><td>书叶高</td><td>书叶高度的像素值</td></tr><tr><td>page_frame</td><td>书叶版框位置</td><td>书叶版框的像素位置,以“,”分隔开的4个数值,依次代表左上右下的像素值</td></tr><tr><td>image_name</td><td>书叶图像的名称</td><td>书叶文件对应的原图的名称</td></tr><tr><td>format_texts</td><td>文本版式对应的文字列表</td><td>定义一组文本版式对应的文字</td><td>无</td><td>无</td><td>无</td><td></td></tr><tr><td>format_text</td><td>文本版式对应的文字</td><td>format_texts 的子节点,该文字的坐标及字体效果等从版式文件中取得</td><td>无</td><td>无</td><td>无</td><td></td></tr><tr><td>blocks</td><td>图文区域列表</td><td>定义一组图文区域</td><td>无</td><td>无</td><td>无</td><td></td></tr><tr><td rowspan="2">image_block</td><td rowspan="2">插图图像区域</td><td rowspan="2">blocks 的子节点,定义一个插图图像区域</td><td>region</td><td>插图区域位置</td><td>插图的矩形区域位置,属性值为矩形的左上右下4边的像素值以符号“,”连接</td><td rowspan="2"></td></tr><tr><td>image_name</td><td>插图的图像文件名</td><td>插图图像保存在 Cutout 文件夹中</td></tr><tr><td>text_block</td><td>文本区域</td><td>blocks 的子节点,定义一个文本区域</td><td>region</td><td>文本区域位置</td><td>文本的矩形区域位置,属性值为矩形的左上右下4边的像素值以符号“,”连接</td><td></td></tr><tr><td rowspan="5">text_line</td><td rowspan="5">文本行</td><td rowspan="5">text_block 的子节点,定义一个文本行</td><td>region</td><td>文本行的区域位置</td><td>文本行的矩形区域位置,属性值为矩形的左上右下4边的像素值以符号“,”连接</td><td rowspan="5"></td></tr><tr><td>column_index</td><td>栏的索引值</td><td>文本行所属栏的索引,从0开始,属性信息为空时表示没有分栏</td></tr><tr><td>direction</td><td>文字方向</td><td>0:横排1:竖排</td></tr><tr><td>para_style_id</td><td>段落样式ID</td><td>段落样式定义见版式文件</td></tr><tr><td>bussiness_type</td><td>大小字</td><td>0:大字1:小字</td></tr><tr><td rowspan="4">char</td><td rowspan="4">文本字符</td><td rowspan="4">text_line 的子节点,定义一个文本字符</td><td>region</td><td>文本字符的区域位置</td><td>文本字符的矩形区域位置,属性值为矩形的左上右下4边的像素值以符号“,”连接</td><td rowspan="4"></td></tr><tr><td>font_id</td><td>字体 ID</td><td>字体定义见版式文件</td></tr><tr><td>rotation</td><td>角度</td><td>单个字符的旋转角度</td></tr><tr><td>ids</td><td>表意文字描述字符串</td><td>表意文字描述字符串</td></tr><tr><td rowspan="2">blur</td><td rowspan="2">模糊字</td><td rowspan="2">text_line 或 format_text 的子节点,定义一个模糊字</td><td>region</td><td>模糊字的区域位置</td><td>模糊字的矩形区域位置,属性值为矩形的左上右下4边的像素值以符号“,”连接</td><td rowspan="2"></td></tr><tr><td>image_name</td><td>模糊字抠图文件名</td><td>模糊字抠图的图像文件名,图像保存在 Cutout 文件夹中</td></tr><tr><td rowspan="2">bracket</td><td rowspan="2">括号</td><td rowspan="2">text_line 或 format_text 的子节点,char、gaiji 或 blur 的父节点,定义一对括号</td><td>style</td><td>括号风格</td><td>0:加框1:加中括号2:加八边形</td><td rowspan="2"></td></tr><tr><td>type</td><td>括号类型</td><td>0:完整的一对括号1:头括号2:尾括号通过定义头括号和尾括号的类型,支持一对括号跨行、跨页的情况</td></tr><tr><td>lines</td><td>线段列表</td><td>定义一组线段</td><td>无</td><td>无</td><td>无</td><td></td></tr><tr><td rowspan="3">line</td><td rowspan="3">线段</td><td rowspan="3">lines 的子节点,定义一条线段</td><td>start_point</td><td>起始点</td><td>起始点坐标的像素值</td><td rowspan="3"></td></tr><tr><td>end_point</td><td>结束点</td><td>结束点坐标的像素值</td></tr><tr><td>weight</td><td>线宽</td><td>像素数线宽</td></tr><tr><td>rectangles</td><td>矩形框列表</td><td>定义一组矩形框</td><td>无</td><td>无</td><td>无</td><td></td></tr><tr><td rowspan="2">rectangle</td><td rowspan="2">矩形框</td><td rowspan="2">rectangles 的子节点,定义一个矩形框</td><td>region</td><td>矩形框位置</td><td>属性值为矩形框的左上右下4边的像素值以符号“,”连接</td><td rowspan="2"></td></tr><tr><td>weight</td><td>线宽</td><td>像素数线宽</td></tr></table>