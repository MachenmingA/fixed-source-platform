package com.fixedsource.db;

import com.fixedsource.service.AiService;
import com.fixedsource.service.BacktestService;
import com.fixedsource.service.DataQualityService;
import com.fixedsource.service.EventRiskService;
import com.fixedsource.service.LabelService;
import com.fixedsource.service.MockSourceService;
import com.fixedsource.service.ReportService;
import com.fixedsource.service.RuleEngineService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class SeedService {

    private static final Logger log = LoggerFactory.getLogger(SeedService.class);
    private final JdbcTemplate jdbc;
    private final MockSourceService mockSource;
    private final RuleEngineService ruleEngine;
    private final AiService aiService;
    private final EventRiskService eventRiskService;
    private final LabelService labelService;
    private final DataQualityService dataQualityService;
    private final BacktestService backtestService;
    private final ReportService reportService;

    @Value("${app.demo.history-days:120}")
    private int historyDays;

    @Value("${app.jev.seed-engine:heuristic}")
    private String seedEngine;

    private record EnterpriseExtra(String address, String legalRepresentative, String contactName,
                                   String contactPhone, double longitude, double latitude,
                                   String productionStatus, String permitNo) {}

    private static final Map<String, EnterpriseExtra> ENTERPRISE_EXTRA = buildEnterpriseExtra();

    private static Map<String, EnterpriseExtra> buildEnterpriseExtra() {
        Map<String, EnterpriseExtra> map = new LinkedHashMap<>();
        map.put("E001", new EnterpriseExtra("北京市海淀区永丰路12号", "张建国", "李强", "010-68761188",
                116.2869, 40.0416, "NORMAL", "91110108MA01HC001001P"));
        map.put("E002", new EnterpriseExtra("北京市朝阳区金盏北路8号", "王海峰", "赵敏", "010-85762233",
                116.4953, 39.9490, "NORMAL", "91110105MA01BC002001P"));
        map.put("E003", new EnterpriseExtra("北京市昌平区生命科学园路21号", "陈立", "刘莹", "010-80726655",
                116.2479, 40.2201, "NORMAL", "91110114MA01JB003001P"));
        map.put("E004", new EnterpriseExtra("北京市通州区宋庄镇工业区6号", "侯志强", "孙倩", "010-89586677",
                116.6589, 39.9090, "LIMITED", "91110112MA01TD004001P"));
        map.put("E005", new EnterpriseExtra("北京市丰台区南苑路36号", "周文", "杨帆", "010-67991234",
                116.2870, 39.8580, "NORMAL", "91110106MA01LY005001P"));
        map.put("E006", new EnterpriseExtra("北京市大兴区亦庄经济开发区兴业街9号", "马俊", "高蕾", "010-67893322",
                116.3410, 39.7260, "NORMAL", "91110115MA01HX006001P"));
        map.put("E007", new EnterpriseExtra("北京市房山区燕山新材料基地纬三路5号", "冯磊", "韩梅", "010-69345566",
                116.1430, 39.7490, "LIMITED", "91110111MA01YS007001P"));
        map.put("E008", new EnterpriseExtra("北京市顺义区空港工业区B区天纬四街7号", "朱明", "董然", "010-80497788",
                116.6540, 40.1300, "NORMAL", "91110113MA01QY008001P"));
        map.put("E009", new EnterpriseExtra("北京市海淀区永丰产业基地丰贤中路15号", "刘志远", "沈悦", "010-62887766",
                116.3100, 40.0300, "NORMAL", "91110108MA01RK009001P"));
        map.put("E010", new EnterpriseExtra("北京市石景山区八大处路27号", "韩立", "崔杰", "010-68873344",
                116.2230, 39.9060, "NORMAL", "91110107MA01JQ010001P"));
        map.put("E011", new EnterpriseExtra("北京市门头沟区永定镇工业区8号", "赵军", "钱程", "010-69801234",
                116.1010, 39.9400, "NORMAL", "91110109MA01JR011001P"));
        map.put("E012", new EnterpriseExtra("北京市顺义区仁和镇工业区12号", "孙浩", "李娜", "010-89493321",
                116.6540, 40.1280, "NORMAL", "91110113MA01QC012001P"));
        map.put("E013", new EnterpriseExtra("北京市大兴区亦庄经济技术开发区科创街18号", "周涛", "吴敏", "010-67885566",
                116.5060, 39.7950, "NORMAL", "91110115MA01BD013001P"));
        map.put("E014", new EnterpriseExtra("北京市昌平区马池口镇家具产业园6号", "郑凯", "王芳", "010-60772211",
                116.2310, 40.2200, "LIMITED", "91110114MA01JJ014001P"));
        map.put("E015", new EnterpriseExtra("北京市通州区漷县镇工业区9号", "冯强", "陈静", "010-80596677",
                116.6580, 39.9020, "NORMAL", "91110112MA01XJ015001P"));
        map.put("E016", new EnterpriseExtra("北京市房山区琉璃河镇建材基地3号", "蒋伟", "褚红", "010-89381234",
                116.1430, 39.7490, "NORMAL", "91110111MA01SN016001P"));
        map.put("E017", new EnterpriseExtra("北京市平谷区兴谷开发区纺织路5号", "沈磊", "卫娟", "010-69962233",
                117.1210, 40.1400, "LIMITED", "91110117MA01FZ017001P"));
        map.put("E018", new EnterpriseExtra("北京市怀柔区庙城镇供热厂路2号", "韩冰", "杨丽", "010-69643355",
                116.6320, 40.3160, "NORMAL", "91110116MA01GR018001P"));
        map.put("E019", new EnterpriseExtra("北京市密云区经济开发区酒厂路7号", "曹阳", "朱琳", "010-69087766",
                116.8430, 40.3770, "NORMAL", "91110118MA01JY019001P"));
        map.put("E020", new EnterpriseExtra("北京市延庆区康庄镇中药园4号", "谢峰", "秦悦", "010-69131122",
                115.9750, 40.4560, "NORMAL", "91110119MA01ZY020001P"));
        map.put("E021", new EnterpriseExtra("北京市朝阳区酒仙桥电子城7号", "邓超", "许晴", "010-64372288",
                116.4860, 39.9210, "NORMAL", "91110105MA01DZ021001P"));
        map.put("E022", new EnterpriseExtra("北京市海淀区上地信息路11号", "罗斌", "何洁", "010-62985544",
                116.2980, 40.0420, "NORMAL", "91110108MA01JC022001P"));
        map.put("E023", new EnterpriseExtra("北京市丰台区北宫镇餐厨处理厂1号", "高翔", "吕薇", "010-83891166",
                116.2870, 39.8580, "NORMAL", "91110106MA01CC023001P"));
        map.put("E024", new EnterpriseExtra("北京市石景山区古城机械厂路6号", "林涛", "苏静", "010-88912233",
                116.2230, 39.9060, "NORMAL", "91110107MA01JX024001P"));
        map.put("E025", new EnterpriseExtra("北京市大兴区黄村镇印刷包装园8号", "魏东", "丁玲", "010-69234455",
                116.3410, 39.7260, "NORMAL", "91110115MA01YS025001P"));
        map.put("E026", new EnterpriseExtra("北京市通州区梨园镇汽修园15号", "袁华", "范敏", "010-81526677",
                116.6580, 39.9090, "LIMITED", "91110112MA01WX026001P"));
        map.put("E027", new EnterpriseExtra("北京市顺义区牛栏山镇食品园10号", "唐勇", "石蕾", "010-69417788",
                116.6540, 40.1300, "NORMAL", "91110113MA01YL027001P"));
        map.put("E028", new EnterpriseExtra("北京市昌平区中关村生命科学园28号", "薛刚", "白露", "010-80729911",
                116.2480, 40.2200, "NORMAL", "91110114MA01ZY028001P"));
        map.put("E029", new EnterpriseExtra("北京市房山区阎村镇防水材料基地5号", "贺军", "常青", "010-89318899",
                116.1430, 39.7490, "NORMAL", "91110111MA01FS029001P"));
        map.put("E030", new EnterpriseExtra("北京市门头沟区污水厂路1号", "毛磊", "文静", "010-69851122",
                116.1020, 39.9410, "NORMAL", "91110109MA01WS030001P"));
        return map;
    }

    public SeedService(JdbcTemplate jdbc, MockSourceService mockSource, RuleEngineService ruleEngine,
                       AiService aiService, EventRiskService eventRiskService, LabelService labelService,
                       DataQualityService dataQualityService, BacktestService backtestService, ReportService reportService) {
        this.jdbc = jdbc;
        this.mockSource = mockSource;
        this.ruleEngine = ruleEngine;
        this.aiService = aiService;
        this.eventRiskService = eventRiskService;
        this.labelService = labelService;
        this.dataQualityService = dataQualityService;
        this.backtestService = backtestService;
        this.reportService = reportService;
    }

    @Transactional
    public void seedIfNeeded() {
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM enterprise", Integer.class);
        if (count != null && count > 0) {
            log.info("Seed data already exists, skip.");
            return;
        }
        log.info("Seeding fixed-source demo data...");
        insertBaseData();
        String batchNo = "SEED-" + LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMddHHmmss"));
        int inserted = insertMonitoring(batchNo, LocalDate.now().minusDays(historyDays), LocalDate.now().minusDays(1));
        jdbc.update("""
                INSERT INTO collect_batch(batch_no,biz_date,source,status,expected_count,received_count,success_count,failed_count,
                    started_at,finished_at,message)
                VALUES (?,?,?,?,?,?,?,?,?,?,?)
                """,
                batchNo, Date.valueOf(LocalDate.now().minusDays(1)), "MOCK-SEED", "SUCCESS",
                mockSource.totalExpectedPerDay() * historyDays, inserted, inserted, 0,
                Timestamp.valueOf(LocalDateTime.now().minusSeconds(2)), Timestamp.valueOf(LocalDateTime.now()),
                "初始化 " + historyDays + " 天模拟监测数据，含历史异常与业务链");
        for (int offset = historyDays; offset >= 1; offset--) {
            LocalDate date = LocalDate.now().minusDays(offset);
            ruleEngine.runForDate(date, batchNo);
            eventRiskService.rebuildForDate(date);
        }
        seedBusinessChain();
        // 先有历史结论，再带历史案例跑研判，避免把未来结果泄漏给过去。
        for (int offset = historyDays; offset >= 1; offset--) {
            LocalDate date = LocalDate.now().minusDays(offset);
            aiService.assessNewClues(date, seedEngine);
            eventRiskService.rebuildForDate(date);
        }
        eventRiskService.rebuildRiskForAll();
        seedReports();
        log.info("Seed complete: {} days, {} monitoring rows, clues={}, events={}, tasks={}",
                historyDays, inserted, clueCount(), eventCount(), taskCount());
    }

    public void ensureSupplementalData() {
        LocalDate today = LocalDate.now();
        ensureEnterpriseProfileData();
        ensurePublicReferenceData();
        ensureDataHubData();
        Integer sources = jdbc.queryForObject("SELECT COUNT(*) FROM data_source_config", Integer.class);
        if (sources == null || sources == 0) {
            jdbc.update("INSERT INTO data_source_config(id,name,source_type,base_url,auth_type,enabled,version,description) VALUES (?,?,?,?,?,?,?,?)",
                    "MOCK-SOURCE", "北京市固定污染源模拟数据源", "MOCK", "http://127.0.0.1:8080/mock-source/v1",
                    "AppKey/HMAC", true, "v1", "独立模拟源，后续可切换真实监测平台接口");
        }
        boolean todaySeeded = ensureTodayData();
        ensureDispatchOutbox();
        int labels = labelService.syncRange(today.minusDays(historyDays), today);
        int dq = dataQualityService.backfill(today.minusDays(30), today);
        Integer runs = jdbc.queryForObject("SELECT COUNT(*) FROM backtest_run", Integer.class);
        if (todaySeeded || runs == null || runs == 0) {
            backtestService.run(today.minusDays(7), today, "system");
        }
        log.info("Supplemental data ready: todaySeeded={}, labels={}, dataQualityIssues={}", todaySeeded, labels, dq);
    }

    /**
     * 历史任务在种子里直接写了 dispatched_at，没有对应 outbox 消息；
     * 启动时按任务补齐，保证集成对账页和任务详情能看到可追溯的下发记录。
     */
    private void ensureDispatchOutbox() {
        List<Map<String, Object>> tasks = jdbc.queryForList("""
                SELECT t.id, t.task_no AS taskNo, t.dispatched_at AS dispatchedAt
                FROM inspection_task t
                WHERE t.dispatched_at IS NOT NULL
                  AND NOT EXISTS (SELECT 1 FROM dispatch_outbox o WHERE o.task_id=t.id)
                ORDER BY t.id
                """);
        int created = 0;
        for (Map<String, Object> row : tasks) {
            long taskId = ((Number) row.get("id")).longValue();
            String taskNo = String.valueOf(row.get("taskNo"));
            Timestamp dispatchedAt = (Timestamp) row.get("dispatchedAt");
            jdbc.update("""
                    INSERT INTO dispatch_outbox(message_no,task_id,task_no,target,status,retry_count,
                        request_json,response_json,created_at,updated_at)
                    VALUES (?,?,?,?,?,?,?,?,?,?)
                    """, "MSG-SEED-" + taskId, taskId, taskNo, "mobile-h5", "SENT", 0,
                    "{\"taskNo\":\"" + taskNo + "\",\"target\":\"mobile-h5\",\"source\":\"seed-backfill\"}",
                    "{\"accepted\":true,\"receiptNo\":\"RCP-" + taskId + "\"}",
                    dispatchedAt, dispatchedAt);
            created++;
        }
        if (created > 0) log.info("Dispatch outbox backfilled for {} dispatched tasks", created);
    }

    private void ensureDataHubData() {
        // 数据发送平台只负责基础数据。若检测到上一版包含事件/风险/任务等加工结果的旧目录，
        // 清空国家数据仓的数据包与投递历史，重新按基础数据域生成演示数据。
        Integer legacy = jdbc.queryForObject("""
                SELECT COUNT(*) FROM data_catalog
                WHERE code IN ('ABNORMAL_EVENT','RISK_PROFILE','TASK_CLOSURE')
                """, Integer.class);
        Integer publicCatalog = jdbc.queryForObject("""
                SELECT COUNT(*) FROM data_catalog WHERE code='KEY_DISCHARGE_UNIT'
                """, Integer.class);
        boolean needReset = (legacy != null && legacy > 0) || (publicCatalog == null || publicCatalog == 0);
        if (needReset) {
            jdbc.update("DELETE FROM data_receipt");
            jdbc.update("DELETE FROM data_dispatch");
            jdbc.update("DELETE FROM data_package");
            jdbc.update("DELETE FROM data_catalog");
        }
        String[][] catalogs = {
                {"ENTERPRISE_MASTER", "企业基础信息", "基础数据", "CONTROLLED",
                        "/api/data-service/v1/export/ENTERPRISE_MASTER",
                        "企业主体、生产状态、排污许可、地址、联络信息与地图坐标"},
                {"MONITOR_POINT_MASTER", "排口与监测点", "基础数据", "CONTROLLED",
                        "/api/data-service/v1/export/MONITOR_POINT_MASTER",
                        "企业排口、监测点类型、运行状态与关联污染物"},
                {"POLLUTANT_STANDARD", "污染物与排放限值", "标准数据", "PUBLIC",
                        "/api/data-service/v1/export/POLLUTANT_STANDARD",
                        "污染物编码、计量单位、排放限值与标准依据"},
                {"MONITORING_HOURLY", "小时监测明细", "监测数据", "CONTROLLED",
                        "/api/data-service/v1/export/MONITORING_HOURLY",
                        "排口/监测点小时实测值、折算值、流量与数据状态"},
                {"MONITORING_DAILY", "日监测指标", "监测数据", "CONTROLLED",
                        "/api/data-service/v1/export/MONITORING_DAILY",
                        "按企业、点位、污染物聚合的日样本数、最小/最大/均值与异常数"},
                {"KEY_DISCHARGE_UNIT", "重点排污单位公开名录", "公开数据", "PUBLIC",
                        "/api/data-service/v1/export/KEY_DISCHARGE_UNIT",
                        "来源：北京市生态环境局、朝阳区生态环境局历年公开名录；含企业名称、区域、信用代码和名录类别"},
                {"STANDARD_LIBRARY", "公开标准与依据", "公开数据", "PUBLIC",
                        "/api/data-service/v1/export/STANDARD_LIBRARY",
                        "来源：国家标准全文公开系统、生态环境部；含标准号、发布/实施日期、适用范围和数据平台入口"}
        };
        for (String[] item : catalogs) {
            Integer exists = jdbc.queryForObject("SELECT COUNT(*) FROM data_catalog WHERE code=?", Integer.class, item[0]);
            if (exists == null || exists == 0) {
                jdbc.update("""
                        INSERT INTO data_catalog(code,name,category,sensitivity,source_api,description,enabled)
                        VALUES (?,?,?,?,?,?,TRUE)
                        """, item[0], item[1], item[2], item[3], item[4], item[5]);
            }
            jdbc.update("UPDATE data_catalog SET source_api=? WHERE code=? AND source_api<>?", item[4], item[0], item[4]);
        }
        String[][] subscribers = {
                {"NPE", "国家排污许可信息平台", "国家级", "/mock-consumer/v1/npe/ingest",
                        "npe-open-key", "npe-demo-secret-2026",
                        "ENTERPRISE_MASTER,MONITOR_POINT_MASTER,MONITORING_DAILY,KEY_DISCHARGE_UNIT,STANDARD_LIBRARY"},
                {"ENF", "北京市生态环境执法平台", "省级", "/mock-consumer/v1/enf/ingest",
                        "enf-open-key", "enf-demo-secret-2026",
                        "ENTERPRISE_MASTER,MONITOR_POINT_MASTER,MONITORING_HOURLY,POLLUTANT_STANDARD,KEY_DISCHARGE_UNIT,STANDARD_LIBRARY"},
                {"CITY", "城市运行管理平台", "市级", "/mock-consumer/v1/city/ingest",
                        "city-open-key", "city-demo-secret-2026",
                        "MONITORING_HOURLY,MONITORING_DAILY,POLLUTANT_STANDARD,STANDARD_LIBRARY"},
                {"OPEN", "国家公共数据开放平台", "国家级", "/mock-consumer/v1/open/ingest",
                        "open-open-key", "open-demo-secret-2026",
                        "ENTERPRISE_MASTER,MONITOR_POINT_MASTER,POLLUTANT_STANDARD,MONITORING_DAILY,KEY_DISCHARGE_UNIT,STANDARD_LIBRARY"},
                {"EDGE", "海淀区生态环境分局边缘节点", "区级", "/mock-consumer/v1/edge/ingest",
                        "edge-open-key", "edge-demo-secret-2026",
                        "MONITORING_HOURLY,MONITORING_DAILY", "FALSE"}
        };
        for (String[] item : subscribers) {
            Integer exists = jdbc.queryForObject("SELECT COUNT(*) FROM data_subscriber WHERE code=?", Integer.class, item[0]);
            if (exists == null || exists == 0) {
                jdbc.update("""
                        INSERT INTO data_subscriber(code,name,system_type,endpoint,app_key,app_secret,datasets,enabled)
                        VALUES (?,?,?,?,?,?,?,?)
                        """, item[0], item[1], item[2], item[3], item[4], item[5], item[6],
                        item.length < 8 || Boolean.parseBoolean(item[7]));
            } else {
                // 订阅关系按基础数据目录收敛；接收地址、密钥和启停状态保留人工配置。
                jdbc.update("UPDATE data_subscriber SET datasets=? WHERE code=?", item[6], item[0]);
            }
        }
    }

    private void ensurePublicReferenceData() {
        Integer units = jdbc.queryForObject("""
                SELECT COUNT(*) FROM public_reference_item WHERE dataset_code='KEY_DISCHARGE_UNIT'
                """, Integer.class);
        if (units == null || units == 0) {
            for (PublicDataSeed.KeyUnit item : PublicDataSeed.KEY_UNITS) {
                jdbc.update("""
                        INSERT INTO public_reference_item(dataset_code,record_key,title,category,region,
                            credit_code,source_name,source_url,annual)
                        VALUES ('KEY_DISCHARGE_UNIT',?,?,?,?,?,?,?,?)
                        """, item.recordKey(), item.title(), item.category(), item.region(),
                        item.creditCode(), item.sourceName(), item.sourceUrl(), item.annual());
            }
        }
        Integer standards = jdbc.queryForObject("""
                SELECT COUNT(*) FROM public_reference_item WHERE dataset_code='STANDARD_LIBRARY'
                """, Integer.class);
        if (standards == null || standards == 0) {
            for (PublicDataSeed.Standard item : PublicDataSeed.STANDARDS) {
                jdbc.update("""
                        INSERT INTO public_reference_item(dataset_code,record_key,title,category,standard_code,
                            issuer,publish_date,effective_date,scope_text,source_name,source_url)
                        VALUES ('STANDARD_LIBRARY',?,?,?,?,?,?,?,?,?,?)
                        """, item.recordKey(), item.title(), item.category(), item.standardCode(),
                        item.issuer(), java.sql.Date.valueOf(item.publishDate()),
                        java.sql.Date.valueOf(item.effectiveDate()), item.scope(),
                        item.sourceName(), item.sourceUrl());
            }
        }
    }

    private void ensureEnterpriseProfileData() {
        for (MockSourceService.EnterpriseDef enterprise : MockSourceService.ENTERPRISES) {
            EnterpriseExtra extra = ENTERPRISE_EXTRA.get(enterprise.id());
            if (extra == null) continue;
            jdbc.update("""
                    UPDATE enterprise SET
                        address=COALESCE(address, ?),
                        legal_representative=COALESCE(legal_representative, ?),
                        contact_name=COALESCE(contact_name, ?),
                        contact_phone=COALESCE(contact_phone, ?),
                        longitude=COALESCE(longitude, ?),
                        latitude=COALESCE(latitude, ?),
                        production_status=COALESCE(production_status, ?),
                        permit_no=COALESCE(permit_no, ?),
                        status=COALESCE(status, 'ACTIVE'),
                        updated_at=COALESCE(updated_at, CURRENT_TIMESTAMP)
                    WHERE id=?
                    """, extra.address(), extra.legalRepresentative(), extra.contactName(), extra.contactPhone(),
                    extra.longitude(), extra.latitude(), extra.productionStatus(), extra.permitNo(), enterprise.id());
        }
    }

    private boolean ensureTodayData() {
        LocalDate today = LocalDate.now();
        Integer count = jdbc.queryForObject("""
                SELECT COUNT(*) FROM monitoring_record WHERE monitor_time >= ? AND monitor_time < ?
                """, Integer.class, Timestamp.valueOf(today.atStartOfDay()), Timestamp.valueOf(today.plusDays(1).atStartOfDay()));
        if (count != null && count > 0) return false;
        String batchNo = "SEED-TODAY-" + LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMddHHmmss"));
        int inserted = insertMonitoring(batchNo, today, today);
        jdbc.update("""
                INSERT INTO collect_batch(batch_no,biz_date,source,status,expected_count,received_count,success_count,failed_count,
                    started_at,finished_at,message)
                VALUES (?,?,?,?,?,?,?,?,?,?,?)
                """, batchNo, Date.valueOf(today), "MOCK-SEED-TODAY", "SUCCESS",
                mockSource.totalExpectedPerDay(), inserted, inserted, 0,
                Timestamp.valueOf(LocalDateTime.now().minusSeconds(1)), Timestamp.valueOf(LocalDateTime.now()),
                "初始化当日模拟数据，补齐今日测试标签与线索");
        ruleEngine.runForDate(today, batchNo);
        aiService.assessNewClues(today);
        eventRiskService.rebuildForDate(today);
        eventRiskService.rebuildRiskForAll();
        log.info("Today's demo data seeded: {} rows", inserted);
        return true;
    }

    private void insertBaseData() {
        for (MockSourceService.EnterpriseDef e : MockSourceService.ENTERPRISES) {
            jdbc.update("INSERT INTO enterprise(id,name,industry,region,management_level,credit_code,risk_score,risk_level) VALUES (?,?,?,?,?,?,?,?)",
                    e.id(), e.name(), e.industry(), e.region(), e.level(), e.creditCode(), 0, "B");
        }
        for (MockSourceService.PointDef p : MockSourceService.POINTS) {
            jdbc.update("INSERT INTO monitor_point(id,enterprise_id,outlet_name,point_name,point_type,status) VALUES (?,?,?,?,?,?)",
                    p.id(), p.enterpriseId(), p.outletName(), p.pointName(), p.type(), "NORMAL");
        }
        for (MockSourceService.PollutantDef p : MockSourceService.POLLUTANTS) {
            jdbc.update("INSERT INTO pollutant(code,name,unit,limit_value,standard_ref) VALUES (?,?,?,?,?)",
                    p.code(), p.name(), p.unit(), p.limit(), p.standardRef());
        }
    }

    private int insertMonitoring(String batchNo, LocalDate start, LocalDate end) {
        String sql = """
                MERGE INTO monitoring_record(enterprise_id,point_id,pollutant_code,monitor_time,measured_value,
                    converted_value,flow_value,data_status,batch_no)
                KEY(point_id,pollutant_code,monitor_time)
                VALUES (?,?,?,?,?,?,?,?,?)
                """;
        List<Object[]> args = new ArrayList<>();
        LocalDate d = start;
        while (!d.isAfter(end)) {
            for (MockSourceService.MonitoringRow row : mockSource.generateDay(d)) {
                args.add(new Object[]{row.enterpriseId(), row.pointId(), row.pollutantCode(), Timestamp.valueOf(row.time()),
                        row.value(), row.converted(), row.flow(), row.status(), batchNo});
            }
            d = d.plusDays(1);
        }
        jdbc.batchUpdate(sql, args);
        return args.size();
    }

    private int clueCount() {
        Integer n = jdbc.queryForObject("SELECT COUNT(*) FROM clue", Integer.class);
        return n == null ? 0 : n;
    }

    private int eventCount() {
        Integer n = jdbc.queryForObject("SELECT COUNT(*) FROM abnormal_event", Integer.class);
        return n == null ? 0 : n;
    }

    private int taskCount() {
        Integer n = jdbc.queryForObject("SELECT COUNT(*) FROM inspection_task", Integer.class);
        return n == null ? 0 : n;
    }

    /**
     * 给历史事件补任务、反馈和报告，让工作台与闭环统计有真实分布；
     * 最近 3 天的数据保持待处理，作为演示时的实时待办。
     */
    private void seedBusinessChain() {
        List<Map<String, Object>> events = jdbc.queryForList("""
                SELECT ev.id AS eventId, ev.start_time AS startTime, ev.title,
                       (SELECT MIN(c.id) FROM clue c WHERE c.event_id=ev.id) AS clueId
                FROM abnormal_event ev
                WHERE ev.status='PENDING'
                ORDER BY ev.start_time
                """);
        int tasks = 0;
        int feedbacks = 0;
        int revoked = 0;
        for (Map<String, Object> row : events) {
            long eventId = ((Number) row.get("eventId")).longValue();
            LocalDateTime start = ((Timestamp) row.get("startTime")).toLocalDateTime();
            int age = (int) ChronoUnit.DAYS.between(start.toLocalDate(), LocalDate.now());
            if (age < 3) continue;
            String target = seedTarget(age, eventId);
            if ("PENDING".equals(target)) continue;
            String clueStatus = switch (target) {
                case "PENDING_DISPATCH" -> "CONFIRMED";
                case "REVOKED" -> "REVOKED";
                default -> target;
            };
            jdbc.update("UPDATE clue SET status=? WHERE event_id=?", clueStatus, eventId);
            if ("REVOKED".equals(target)) {
                revoked++;
                continue;
            }

            Long clueId = row.get("clueId") == null ? null : ((Number) row.get("clueId")).longValue();
            if (clueId == null) continue;
            String taskNo = "TSK-SEED-" + eventId;
            String taskTitle = String.valueOf(row.get("title"));
            String assignee = Math.floorMod(eventId, 2) == 0 ? "现场核查一组" : "现场核查二组";
            LocalDateTime created = start.plusHours(2);
            LocalDateTime dispatchedAt = "PENDING_DISPATCH".equals(target) ? null : created.plusHours(1);
            LocalDateTime dueAt = "PENDING_DISPATCH".equals(target)
                    ? LocalDateTime.now().plusHours(6 + Math.floorMod(eventId, 42))
                    : created.plusHours(24);
            LocalDateTime feedbackAt = switch (target) {
                case "FEEDBACK", "CLOSED" -> created.plusHours(20);
                default -> null;
            };
            LocalDateTime closedAt = "CLOSED".equals(target) ? created.plusHours(28) : null;
            jdbc.update("""
                    INSERT INTO inspection_task(task_no,clue_id,event_id,enterprise_id,title,status,assignee,
                        sla_hours,created_at,due_at,dispatched_at,feedback_at,closed_at)
                    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
                    """, taskNo, clueId, eventId,
                    jdbc.queryForObject("SELECT enterprise_id FROM abnormal_event WHERE id=?", String.class, eventId),
                    taskTitle, target, assignee, 24,
                    Timestamp.valueOf(created), Timestamp.valueOf(dueAt),
                    timestamp(dispatchedAt), timestamp(feedbackAt), timestamp(closedAt));
            tasks++;
            if (feedbackAt != null) {
                Long taskId = jdbc.queryForObject("SELECT id FROM inspection_task WHERE task_no=?", Long.class, taskNo);
                int feedbackRoll = (int) Math.floorMod(eventId * 17, 100);
                String result = feedbackRoll < 50 ? "属实" : feedbackRoll < 75 ? "部分属实" : "不属实";
                jdbc.update("""
                        INSERT INTO task_feedback(feedback_no,task_id,task_no,inspector,result,problem,disposal,
                            submitted_at)
                        VALUES (?,?,?,?,?,?,?,?)
                        """, "FB-SEED-" + eventId, taskId, taskNo, assignee, result,
                        "现场核查发现治理设施运行记录不完整", "责令补充运行台账并加强巡检",
                        Timestamp.valueOf(feedbackAt));
                feedbacks++;
            }
        }

        for (int offset = historyDays; offset >= 1; offset--) {
            eventRiskService.rebuildForDate(LocalDate.now().minusDays(offset));
        }

        log.info("Business chain seeded: tasks={}, feedbacks={}, revoked={}", tasks, feedbacks, revoked);
    }

    private void seedReports() {
        List<Long> closedEvents = jdbc.queryForList("""
                SELECT DISTINCT event_id FROM inspection_task
                WHERE status='CLOSED' AND event_id IS NOT NULL
                ORDER BY event_id DESC LIMIT 20
                """, Long.class);
        int reports = 0;
        for (Long eventId : closedEvents) {
            try {
                reportService.generate(eventId, "system");
                reports++;
            } catch (Exception e) {
                log.warn("Seed report failed for event {}: {}", eventId, e.getMessage());
            }
        }
        log.info("Seed reports generated: {}", reports);
    }

    private String seedTarget(int age, long eventId) {
        int r = (int) Math.floorMod(eventId * 37, 100);
        if (age < 8) {
            if (r < 12) return "REVOKED";
            if (r < 30) return "PENDING_DISPATCH";
            if (r < 45) return "DISPATCHED";
            if (r < 55) return "IN_PROGRESS";
            if (r < 70) return "FEEDBACK";
            return "PENDING";
        }
        if (age < 30) {
            if (r < 10) return "REVOKED";
            if (r < 18) return "PENDING_DISPATCH";
            if (r < 30) return "DISPATCHED";
            if (r < 40) return "IN_PROGRESS";
            if (r < 65) return "FEEDBACK";
            if (r < 85) return "CLOSED";
            return "PENDING";
        }
        if (age < 60) {
            if (r < 10) return "REVOKED";
            if (r < 8) return "PENDING_DISPATCH";
            if (r < 15) return "DISPATCHED";
            if (r < 20) return "IN_PROGRESS";
            if (r < 40) return "FEEDBACK";
            if (r < 80) return "CLOSED";
            return "PENDING";
        }
        if (r < 15) return "REVOKED";
        if (r < 12) return "FEEDBACK";
        if (r < 85) return "CLOSED";
        return "PENDING";
    }

    private Timestamp timestamp(LocalDateTime value) {
        return value == null ? null : Timestamp.valueOf(value);
    }
}
