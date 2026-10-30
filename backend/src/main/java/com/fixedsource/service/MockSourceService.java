package com.fixedsource.service;

import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;

@Service
public class MockSourceService {

    public record EnterpriseDef(String id, String name, String industry, String region, String level, String creditCode) {}
    public record PointDef(String id, String enterpriseId, String outletName, String pointName, String type, List<String> pollutants) {}
    public record PollutantDef(String code, String name, String unit, double limit, String standardRef) {}
    public record MonitoringRow(String enterpriseId, String pointId, String pollutantCode, LocalDateTime time,
                                double value, double converted, double flow, String status) {}
    public record Anomaly(String type, int startHour, int endHour, double value, String status) {}

    public static final List<EnterpriseDef> ENTERPRISES = List.of(
            new EnterpriseDef("E001", "华辰热电有限公司", "电力热力", "海淀区", "重点", "91110108MA01HC001"),
            new EnterpriseDef("E002", "北辰化工有限公司", "化工", "朝阳区", "重点", "91110105MA01BC002"),
            new EnterpriseDef("E003", "京北制药股份有限公司", "医药制造", "昌平区", "一般", "91110114MA01JB003"),
            new EnterpriseDef("E004", "通达造纸有限公司", "造纸", "通州区", "重点", "91110112MA01TD004"),
            new EnterpriseDef("E005", "绿源食品有限公司", "食品加工", "丰台区", "一般", "91110106MA01LY005"),
            new EnterpriseDef("E006", "恒信表面涂装有限公司", "表面涂装", "大兴区", "重点", "91110115MA01HX006"),
            new EnterpriseDef("E007", "燕山新材料有限公司", "建材", "房山区", "重点", "91110111MA01YS007"),
            new EnterpriseDef("E008", "清源水务有限公司", "污水处理", "顺义区", "重点", "91110113MA01QY008"),
            new EnterpriseDef("E009", "瑞康生物科技有限公司", "医药制造", "海淀区", "一般", "91110108MA01RK009"),
            new EnterpriseDef("E010", "金桥印刷有限公司", "印刷", "石景山区", "一般", "91110107MA01JQ010"),
            new EnterpriseDef("E011", "京西焚烧发电有限公司", "垃圾焚烧", "门头沟区", "重点", "91110109MA01JR011"),
            new EnterpriseDef("E012", "顺义汽车零部件有限公司", "汽车制造", "顺义区", "重点", "91110113MA01QC012"),
            new EnterpriseDef("E013", "亦庄半导体材料有限公司", "电子制造", "大兴区", "重点", "91110115MA01BD013"),
            new EnterpriseDef("E014", "昌平家具制造有限公司", "家具制造", "昌平区", "一般", "91110114MA01JJ014"),
            new EnterpriseDef("E015", "通州橡胶制品有限公司", "橡胶制品", "通州区", "重点", "91110112MA01XJ015"),
            new EnterpriseDef("E016", "房山水泥制品有限公司", "建材", "房山区", "重点", "91110111MA01SN016"),
            new EnterpriseDef("E017", "平谷纺织印染有限公司", "纺织印染", "平谷区", "重点", "91110117MA01FZ017"),
            new EnterpriseDef("E018", "怀柔集中供热有限公司", "电力热力", "怀柔区", "重点", "91110116MA01GR018"),
            new EnterpriseDef("E019", "密云酒业有限公司", "食品加工", "密云区", "一般", "91110118MA01JY019"),
            new EnterpriseDef("E020", "延庆中药饮片有限公司", "医药制造", "延庆区", "一般", "91110119MA01ZY020"),
            new EnterpriseDef("E021", "朝阳电子组装有限公司", "电子制造", "朝阳区", "一般", "91110105MA01DZ021"),
            new EnterpriseDef("E022", "海淀检测技术有限公司", "科研检测", "海淀区", "一般", "91110108MA01JC022"),
            new EnterpriseDef("E023", "丰台餐厨处理有限公司", "固废处理", "丰台区", "重点", "91110106MA01CC023"),
            new EnterpriseDef("E024", "石景山机械加工有限公司", "机械制造", "石景山区", "一般", "91110107MA01JX024"),
            new EnterpriseDef("E025", "大兴印刷包装有限公司", "印刷", "大兴区", "一般", "91110115MA01YS025"),
            new EnterpriseDef("E026", "通州汽车维修有限公司", "汽车维修", "通州区", "一般", "91110112MA01WX026"),
            new EnterpriseDef("E027", "顺义食品饮料有限公司", "食品加工", "顺义区", "一般", "91110113MA01YL027"),
            new EnterpriseDef("E028", "昌平生物制药有限公司", "医药制造", "昌平区", "重点", "91110114MA01ZY028"),
            new EnterpriseDef("E029", "房山防水材料有限公司", "建材", "房山区", "重点", "91110111MA01FS029"),
            new EnterpriseDef("E030", "门头沟污水处理有限公司", "污水处理", "门头沟区", "重点", "91110109MA01WS030")
    );

    public static final List<PointDef> POINTS = List.of(
            new PointDef("P001-1", "E001", "1号废气排口", "1号机组废气监测点", "废气", List.of("SO2", "NOX", "PM")),
            new PointDef("P001-2", "E001", "2号废气排口", "2号机组废气监测点", "废气", List.of("SO2", "NOX", "PM")),
            new PointDef("P002-1", "E002", "工艺废气排口", "工艺废气监测点", "废气", List.of("SO2", "NOX", "VOC")),
            new PointDef("P002-2", "E002", "锅炉废气排口", "锅炉烟气监测点", "废气", List.of("SO2", "NOX", "PM")),
            new PointDef("P003-1", "E003", "发酵废气排口", "发酵尾气监测点", "废气", List.of("SO2", "NOX", "PM")),
            new PointDef("P003-2", "E003", "污水总排口", "废水总排口监测点", "废水", List.of("COD", "NH3N")),
            new PointDef("P004-1", "E004", "造纸废水总排口", "废水总排口监测点", "废水", List.of("COD", "NH3N")),
            new PointDef("P004-2", "E004", "锅炉废气排口", "锅炉烟气监测点", "废气", List.of("SO2", "NOX", "PM")),
            new PointDef("P005-1", "E005", "食品废水总排口", "废水总排口监测点", "废水", List.of("COD", "NH3N")),
            new PointDef("P005-2", "E005", "燃气锅炉排口", "锅炉烟气监测点", "废气", List.of("NOX", "SO2")),
            new PointDef("P006-1", "E006", "涂装废气排口1", "涂装线1废气监测点", "废气", List.of("VOC", "PM", "SO2")),
            new PointDef("P006-2", "E006", "涂装废气排口2", "涂装线2废气监测点", "废气", List.of("VOC", "PM")),
            new PointDef("P007-1", "E007", "窑炉废气排口", "窑炉烟气监测点", "废气", List.of("SO2", "NOX", "PM")),
            new PointDef("P007-2", "E007", "原料堆场排口", "堆场颗粒物监测点", "废气", List.of("PM", "SO2")),
            new PointDef("P008-1", "E008", "进水监测点", "进水水质监测点", "废水", List.of("COD", "NH3N")),
            new PointDef("P008-2", "E008", "出水总排口", "出水水质监测点", "废水", List.of("COD", "NH3N")),
            new PointDef("P009-1", "E009", "研发废气排口", "研发楼废气监测点", "废气", List.of("VOC", "NOX")),
            new PointDef("P009-2", "E009", "污水总排口", "废水总排口监测点", "废水", List.of("COD", "NH3N")),
            new PointDef("P010-1", "E010", "印刷废气排口", "印刷车间废气监测点", "废气", List.of("VOC", "PM")),
            new PointDef("P010-2", "E010", "危废暂存间排口", "暂存间废气监测点", "废气", List.of("VOC", "SO2")),
            new PointDef("P011-1", "E011", "焚烧烟气排口", "焚烧炉烟气监测点", "废气", List.of("SO2", "NOX", "PM")),
            new PointDef("P011-2", "E011", "渗滤液处理排口", "渗滤液出水监测点", "废水", List.of("COD", "NH3N")),
            new PointDef("P012-1", "E012", "涂装废气排口", "涂装线废气监测点", "废气", List.of("VOC", "PM")),
            new PointDef("P012-2", "E012", "废水总排口", "废水总排口监测点", "废水", List.of("COD", "NH3N")),
            new PointDef("P013-1", "E013", "工艺废气排口", "工艺尾气监测点", "废气", List.of("VOC", "NOX")),
            new PointDef("P013-2", "E013", "废水站排口", "废水站出水监测点", "废水", List.of("COD", "NH3N")),
            new PointDef("P014-1", "E014", "喷漆废气排口", "喷漆房废气监测点", "废气", List.of("VOC", "PM")),
            new PointDef("P015-1", "E015", "密炼废气排口", "密炼车间废气监测点", "废气", List.of("VOC", "PM")),
            new PointDef("P015-2", "E015", "橡胶废水排口", "废水总排口监测点", "废水", List.of("COD", "NH3N")),
            new PointDef("P016-1", "E016", "窑炉废气排口", "窑炉烟气监测点", "废气", List.of("SO2", "NOX", "PM")),
            new PointDef("P017-1", "E017", "定型废气排口", "定型机废气监测点", "废气", List.of("VOC", "PM")),
            new PointDef("P017-2", "E017", "印染废水排口", "印染废水总排口", "废水", List.of("COD", "NH3N")),
            new PointDef("P018-1", "E018", "1号锅炉烟气排口", "1号锅炉监测点", "废气", List.of("SO2", "NOX", "PM")),
            new PointDef("P018-2", "E018", "2号锅炉烟气排口", "2号锅炉监测点", "废气", List.of("NOX", "SO2")),
            new PointDef("P019-1", "E019", "酿造废水排口", "酿造废水监测点", "废水", List.of("COD", "NH3N")),
            new PointDef("P019-2", "E019", "燃气锅炉排口", "锅炉烟气监测点", "废气", List.of("NOX", "SO2")),
            new PointDef("P020-1", "E020", "提取废气排口", "提取车间废气监测点", "废气", List.of("VOC", "PM")),
            new PointDef("P020-2", "E020", "中药废水排口", "废水总排口监测点", "废水", List.of("COD", "NH3N")),
            new PointDef("P021-1", "E021", "焊接废气排口", "焊接车间废气监测点", "废气", List.of("PM", "NOX")),
            new PointDef("P021-2", "E021", "清洗废水排口", "清洗废水监测点", "废水", List.of("COD", "NH3N")),
            new PointDef("P022-1", "E022", "实验废气排口", "实验室废气监测点", "废气", List.of("VOC", "NOX")),
            new PointDef("P022-2", "E022", "实验废水排口", "实验室废水监测点", "废水", List.of("COD", "NH3N")),
            new PointDef("P023-1", "E023", "沼气锅炉排口", "沼气锅炉监测点", "废气", List.of("NOX", "SO2")),
            new PointDef("P023-2", "E023", "渗滤液排口", "渗滤液出水监测点", "废水", List.of("COD", "NH3N")),
            new PointDef("P024-1", "E024", "打磨废气排口", "打磨车间废气监测点", "废气", List.of("PM", "SO2")),
            new PointDef("P025-1", "E025", "印刷废气排口", "印刷车间废气监测点", "废气", List.of("VOC", "PM")),
            new PointDef("P025-2", "E025", "印刷废水排口", "废水总排口监测点", "废水", List.of("COD", "NH3N")),
            new PointDef("P026-1", "E026", "喷漆废气排口", "维修喷漆房监测点", "废气", List.of("VOC", "PM")),
            new PointDef("P027-1", "E027", "锅炉烟气排口", "燃气锅炉监测点", "废气", List.of("NOX", "SO2")),
            new PointDef("P027-2", "E027", "食品废水排口", "废水总排口监测点", "废水", List.of("COD", "NH3N")),
            new PointDef("P028-1", "E028", "发酵废气排口", "发酵车间废气监测点", "废气", List.of("VOC", "PM")),
            new PointDef("P028-2", "E028", "制药废水排口", "废水总排口监测点", "废水", List.of("COD", "NH3N")),
            new PointDef("P029-1", "E029", "沥青废气排口", "沥青车间废气监测点", "废气", List.of("VOC", "PM")),
            new PointDef("P029-2", "E029", "导热油炉排口", "导热油炉监测点", "废气", List.of("NOX", "SO2")),
            new PointDef("P030-1", "E030", "进水监测点", "进水水质监测点", "废水", List.of("COD", "NH3N")),
            new PointDef("P030-2", "E030", "出水总排口", "出水水质监测点", "废水", List.of("COD", "NH3N"))
    );

    public static final List<PollutantDef> POLLUTANTS = List.of(
            new PollutantDef("SO2", "二氧化硫", "mg/m³", 50, "GB 16297-1996"),
            new PollutantDef("NOX", "氮氧化物", "mg/m³", 100, "GB 16297-1996"),
            new PollutantDef("PM", "颗粒物", "mg/m³", 20, "GB 16297-1996"),
            new PollutantDef("COD", "化学需氧量", "mg/L", 500, "GB 8978-1996"),
            new PollutantDef("NH3N", "氨氮", "mg/L", 45, "GB 8978-1996"),
            new PollutantDef("VOC", "挥发性有机物", "mg/m³", 60, "DB11/ 1227-2015")
    );

    private static final Map<String, PointDef> POINT_MAP = new LinkedHashMap<>();
    private static final Map<String, PollutantDef> POLLUTANT_MAP = new LinkedHashMap<>();
    private static final Map<String, Anomaly> ANOMALIES = new LinkedHashMap<>();

    static {
        for (PointDef p : POINTS) POINT_MAP.put(p.id(), p);
        for (PollutantDef p : POLLUTANTS) POLLUTANT_MAP.put(p.code(), p);

        anom(1, "P001-1", "SO2", "EXCEED", 10, 13, 90, "NORMAL");
        anom(1, "P002-1", "NOX", "MISSING", 8, 13, 0, "NORMAL");
        anom(1, "P003-2", "COD", "CONSTANT", 2, 9, 88, "NORMAL");
        anom(1, "P004-2", "SO2", "JUMP", 15, 15, 48, "NORMAL");
        anom(1, "P005-2", "SO2", "STATUS", 5, 7, 40, "FAULT");
        anom(1, "P006-1", "VOC", "EXCEED", 9, 12, 95, "NORMAL");

        anom(2, "P004-1", "COD", "CONSTANT", 0, 7, 120, "NORMAL");
        anom(2, "P007-1", "NOX", "EXCEED", 18, 20, 180, "NORMAL");
        anom(2, "P009-1", "VOC", "MISSING", 14, 17, 0, "NORMAL");
        anom(2, "P010-2", "SO2", "EXCEED", 8, 10, 80, "NORMAL");

        anom(3, "P002-2", "SO2", "EXCEED", 6, 9, 75, "NORMAL");
        anom(3, "P007-2", "SO2", "JUMP", 12, 12, 48, "NORMAL");
        anom(3, "P009-2", "NH3N", "CONSTANT", 10, 16, 18, "NORMAL");

        anom(4, "P001-2", "NOX", "EXCEED", 20, 22, 160, "NORMAL");
        anom(4, "P003-1", "PM", "STATUS", 3, 5, 25, "FAULT");
        anom(4, "P005-2", "SO2", "JUMP", 16, 16, 48, "NORMAL");

        anom(5, "P004-1", "COD", "CONSTANT", 8, 15, 110, "NORMAL");
        anom(5, "P005-1", "NH3N", "MISSING", 0, 5, 0, "NORMAL");
        anom(5, "P010-1", "VOC", "EXCEED", 11, 14, 95, "NORMAL");

        anom(6, "P007-1", "SO2", "EXCEED", 9, 12, 85, "NORMAL");
        anom(6, "P008-2", "COD", "CONSTANT", 1, 8, 95, "NORMAL");
        anom(6, "P009-2", "NH3N", "JUMP", 19, 19, 40, "NORMAL");

        anom(7, "P001-1", "PM", "MISSING", 12, 17, 0, "NORMAL");
        anom(7, "P002-2", "NOX", "EXCEED", 7, 10, 150, "NORMAL");
        anom(7, "P003-2", "COD", "CONSTANT", 4, 10, 88, "NORMAL");

        anom(0, "P001-1", "SO2", "EXCEED", 9, 11, 85, "NORMAL");
        anom(0, "P002-1", "NOX", "MISSING", 4, 8, 0, "NORMAL");
        anom(0, "P003-2", "COD", "CONSTANT", 2, 7, 88, "NORMAL");
        anom(0, "P004-2", "PM", "ZERO", 1, 4, 0, "NORMAL");

        anom(1, "P006-2", "VOC", "ZERO", 3, 6, 0, "NORMAL");
        anom(3, "P008-2", "COD", "EDGE", 9, 12, 0, "NORMAL");
        anom(5, "P009-1", "NOX", "EDGE", 14, 17, 0, "NORMAL");
    }

    private static void anom(int offset, String pointId, String pollutant, String type, int start, int end, double value, String status) {
        ANOMALIES.put(offset + "|" + pointId + "|" + pollutant, new Anomaly(type, start, end, value, status));
    }

    public Map<String, Object> baseDataPayload() {
        List<Map<String, Object>> enterprises = new ArrayList<>();
        for (EnterpriseDef e : ENTERPRISES) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", e.id());
            m.put("name", e.name());
            m.put("industry", e.industry());
            m.put("region", e.region());
            m.put("managementLevel", e.level());
            m.put("creditCode", e.creditCode());
            enterprises.add(m);
        }
        List<Map<String, Object>> points = new ArrayList<>();
        for (PointDef p : POINTS) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", p.id());
            m.put("enterpriseId", p.enterpriseId());
            m.put("outletName", p.outletName());
            m.put("pointName", p.pointName());
            m.put("type", p.type());
            m.put("pollutants", p.pollutants());
            points.add(m);
        }
        List<Map<String, Object>> pollutants = new ArrayList<>();
        for (PollutantDef p : POLLUTANTS) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("code", p.code());
            m.put("name", p.name());
            m.put("unit", p.unit());
            m.put("limit", p.limit());
            m.put("standardRef", p.standardRef());
            pollutants.add(m);
        }
        return Map.of("enterprises", enterprises, "points", points, "pollutants", pollutants);
    }

    public Map<String, Object> monitoringPayload(LocalDate date) {
        List<Map<String, Object>> records = new ArrayList<>();
        for (MonitoringRow r : generateDay(date)) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("enterpriseId", r.enterpriseId());
            m.put("pointId", r.pointId());
            m.put("pollutantCode", r.pollutantCode());
            m.put("monitorTime", r.time().toString());
            m.put("measuredValue", r.value());
            m.put("convertedValue", r.converted());
            m.put("flowValue", r.flow());
            m.put("dataStatus", r.status());
            records.add(m);
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("bizDate", date.toString());
        result.put("expectedCount", totalExpectedPerDay());
        result.put("receivedCount", records.size());
        result.put("records", records);
        return result;
    }

    public List<MonitoringRow> generateDay(LocalDate date) {
        List<MonitoringRow> rows = new ArrayList<>();
        for (PointDef point : POINTS) {
            for (String pollutantCode : point.pollutants()) {
                PollutantDef pollutant = POLLUTANT_MAP.get(pollutantCode);
                for (int hour = 0; hour < 24; hour++) {
                    Anomaly anomaly = anomalyFor(date, point.id(), pollutantCode, hour);
                    if (anomaly != null && "MISSING".equals(anomaly.type())) {
                        continue;
                    }
                    double value = normalValue(point, pollutantCode, hour, date);
                    String status = "NORMAL";
                    if (anomaly != null) {
                        switch (anomaly.type()) {
                            case "EXCEED", "CONSTANT" -> value = anomaly.value();
                            case "JUMP" -> {
                                if (hour == anomaly.startHour()) value = anomaly.value();
                            }
                            case "STATUS" -> status = anomaly.status();
                            case "ZERO" -> value = 0;
                            case "EDGE" -> value = round(pollutant.limit() * 0.93);
                            default -> { }
                        }
                    }
                    double flow = point.type().equals("废水")
                            ? round(80 + Math.abs(Math.sin((point.id() + hour).hashCode() % 97)) * 220)
                            : round(2200 + Math.abs(Math.sin((point.id() + hour + date.getDayOfYear()).hashCode() % 89)) * 3800);
                    rows.add(new MonitoringRow(point.enterpriseId(), point.id(), pollutantCode,
                            date.atTime(hour, 0), round(value), round(value * 1.05), flow, status));
                }
            }
        }
        return rows;
    }

    private double normalValue(PointDef point, String pollutantCode, int hour, LocalDate date) {
        PollutantDef p = POLLUTANT_MAP.get(pollutantCode);
        double base = switch (pollutantCode) {
            case "SO2" -> 22;
            case "NOX" -> 55;
            case "PM" -> 10;
            case "COD" -> 180;
            case "NH3N" -> 18;
            case "VOC" -> 32;
            default -> Math.max(1, p.limit() * 0.4);
        };
        int seed = (point.id() + pollutantCode + date.toString() + hour).hashCode();
        Random random = new Random(seed);
        double wave = 0.82 + 0.28 * Math.abs(Math.sin((hour + point.id().charAt(point.id().length() - 1)) * 0.55));
        double noise = (random.nextDouble() - 0.5) * base * 0.12;
        return base * wave + noise;
    }

    private static final int HISTORY_DAYS = 120;

    private Anomaly anomalyFor(LocalDate date, String pointId, String pollutantCode, int hour) {
        long offset = ChronoUnit.DAYS.between(date, LocalDate.now());
        if (offset < 0 || offset > HISTORY_DAYS) return null;
        if (offset <= 7) {
            // 最近 7 天沿用固定剧本，保证演示可复现。
            long slot = Math.floorMod(date.toEpochDay(), 8);
            Anomaly explicit = ANOMALIES.get(slot + "|" + pointId + "|" + pollutantCode);
            if (explicit != null) {
                return hour >= explicit.startHour() && hour <= explicit.endHour() ? explicit : null;
            }
            if (!isNewPoint(pointId)) return null;
            return generatedAnomalyForHour(date, pointId, pollutantCode, hour, 12);
        }
        return generatedAnomalyForHour(date, pointId, pollutantCode, hour, 5);
    }

    private boolean isNewPoint(String pointId) {
        try {
            return Integer.parseInt(pointId.substring(1, pointId.indexOf('-'))) >= 11;
        } catch (Exception e) {
            return false;
        }
    }

    private Anomaly generatedAnomalyForHour(LocalDate date, String pointId, String pollutantCode, int hour, int chance) {
        Anomaly anomaly = generatedAnomalyForDay(date, pointId, pollutantCode, chance);
        if (anomaly == null) return null;
        return hour >= anomaly.startHour() && hour <= anomaly.endHour() ? anomaly : null;
    }

    private Anomaly generatedAnomalyForDay(LocalDate date, String pointId, String pollutantCode, int chance) {
        long seed = date.toEpochDay() * 1_000_003L + pointId.hashCode() * 31L + pollutantCode.hashCode();
        Random random = new Random(seed);
        if (random.nextInt(100) >= chance) return null;
        int kind = random.nextInt(100);
        String type = kind < 36 ? "EXCEED" : kind < 54 ? "MISSING" : kind < 70 ? "CONSTANT"
                : kind < 80 ? "JUMP" : kind < 88 ? "STATUS" : kind < 94 ? "ZERO" : "EDGE";
        int start;
        int duration;
        switch (type) {
            case "MISSING" -> { start = random.nextInt(16); duration = 4 + random.nextInt(3); }
            case "CONSTANT" -> { start = 1 + random.nextInt(14); duration = 6 + random.nextInt(3); }
            case "JUMP" -> { start = 1 + random.nextInt(21); duration = 0; }
            case "STATUS" -> { start = 1 + random.nextInt(18); duration = 3 + random.nextInt(4); }
            case "ZERO" -> { start = 1 + random.nextInt(18); duration = 3 + random.nextInt(3); }
            case "EDGE" -> { start = 1 + random.nextInt(16); duration = 3 + random.nextInt(3); }
            default -> { start = 1 + random.nextInt(19); duration = 2 + random.nextInt(4); }
        }
        int end = Math.min(23, start + duration);
        PollutantDef pollutant = POLLUTANT_MAP.get(pollutantCode);
        if (pollutant == null) return null;
        double value = switch (type) {
            case "EXCEED" -> round(pollutant.limit() * (1.25 + random.nextDouble() * 0.5));
            case "CONSTANT" -> round(pollutant.limit() * 0.45);
            case "JUMP" -> round(pollutant.limit() * 0.85);
            case "EDGE" -> round(pollutant.limit() * 0.93);
            default -> 0;
        };
        String status = "STATUS".equals(type)
                ? (random.nextBoolean() ? "FAULT" : "CALIBRATION")
                : "NORMAL";
        return new Anomaly(type, start, end, value, status);
    }

    public List<Map<String, Object>> labelsForDate(LocalDate date) {
        long offset = ChronoUnit.DAYS.between(date, LocalDate.now());
        List<Map<String, Object>> labels = new ArrayList<>();
        if (offset < 0 || offset > HISTORY_DAYS) return labels;
        if (offset <= 7) {
            long slot = Math.floorMod(date.toEpochDay(), 8);
            String prefix = slot + "|";
            for (Map.Entry<String, Anomaly> entry : ANOMALIES.entrySet()) {
                if (!entry.getKey().startsWith(prefix)) continue;
                String[] parts = entry.getKey().split("\\|");
                if (parts.length < 3) continue;
                Map<String, Object> label = labelFor(date, parts[1], parts[2], entry.getValue());
                if (label != null) {
                    labels.add(label);
                    addPostExceedLabel(label, entry.getValue(), labels);
                }
            }
        }
        for (PointDef point : POINTS) {
            for (String pollutantCode : point.pollutants()) {
                if (offset <= 7 && !isNewPoint(point.id())) continue;
                Anomaly anomaly = generatedAnomalyForDay(date, point.id(), pollutantCode, offset <= 7 ? 12 : 5);
                if (anomaly == null) continue;
                Map<String, Object> label = labelFor(date, point.id(), pollutantCode, anomaly);
                if (label != null) {
                    labels.add(label);
                    addPostExceedLabel(label, anomaly, labels);
                }
            }
        }
        return labels;
    }

    private void addPostExceedLabel(Map<String, Object> base, Anomaly anomaly, List<Map<String, Object>> labels) {
        if (!"EXCEED".equals(anomaly.type()) || anomaly.endHour() >= 23) return;
        Map<String, Object> derived = new LinkedHashMap<>(base);
        derived.put("ruleCode", "R007");
        derived.put("anomalyType", "POST_EXCEED_DROP");
        derived.put("startHour", anomaly.endHour() + 1);
        derived.put("endHour", anomaly.endHour() + 1);
        derived.put("expectedSeverity", "MEDIUM");
        derived.put("scenario", "POST_EXCEED_DROP");
        derived.put("description", String.valueOf(base.get("description")) + "；次小时骤降");
        labels.add(derived);
    }

    private Map<String, Object> labelFor(LocalDate date, String pointId, String pollutantCode, Anomaly anomaly) {
        PointDef point = point(pointId);
        PollutantDef pollutant = pollutant(pollutantCode);
        if (point == null || pollutant == null) return null;
        String ruleCode = switch (anomaly.type()) {
            case "EXCEED" -> "R001";
            case "MISSING" -> "R002";
            case "CONSTANT" -> "R003";
            case "JUMP" -> "R004";
            case "STATUS" -> "R005";
            case "ZERO" -> "R008";
            case "EDGE" -> "R009";
            default -> "R000";
        };
        String severity = "STATUS".equals(anomaly.type()) ? "HIGH"
                : "EDGE".equals(anomaly.type()) ? "LOW"
                : ("EXCEED".equals(anomaly.type()) && anomaly.value() >= pollutant.limit() * 1.3 ? "HIGH" : "MEDIUM");
        Map<String, Object> label = new LinkedHashMap<>();
        label.put("bizDate", date.toString());
        label.put("enterpriseId", point.enterpriseId());
        label.put("pointId", pointId);
        label.put("pollutantCode", pollutantCode);
        label.put("ruleCode", ruleCode);
        label.put("anomalyType", anomaly.type());
        label.put("startHour", anomaly.startHour());
        label.put("endHour", anomaly.endHour());
        label.put("expectedSeverity", severity);
        label.put("scenario", anomaly.type());
        label.put("description", point.pointName() + " " + pollutant.name() + " " + anomaly.type()
                + " " + anomaly.startHour() + ":00-" + anomaly.endHour() + ":00");
        return label;
    }

    public int totalExpectedPerDay() {
        int total = 0;
        for (PointDef p : POINTS) total += p.pollutants().size() * 24;
        return total;
    }

    public static PointDef point(String id) { return POINT_MAP.get(id); }
    public static PollutantDef pollutant(String code) { return POLLUTANT_MAP.get(code); }
    public static EnterpriseDef enterprise(String id) {
        return ENTERPRISES.stream().filter(e -> e.id().equals(id)).findFirst().orElse(null);
    }

    private static double round(double v) {
        return Math.round(v * 100.0) / 100.0;
    }
}
