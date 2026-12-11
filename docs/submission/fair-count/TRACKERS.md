# How often the count and the share name different releases

43,069 bugs filed from 8 December 2022 to 7 December 2026 on 56 projects of the Apache Software Foundation, read from its public Jira on 8 December 2026. Only the key, the versions a bug affects, its components and the versions that fixed it were read. Fair Count's own rule was run on each project: rows are affected versions, kinds are components.

| | 50 bugs or more a release | 20 or more | 50 or more, each bug in its earliest version only |
| --- | --- | --- | --- |
| Projects with two releases to compare | 16 | 33 | 12 |
| Components where a release has more than its share | 139 | 216 | 117 |
| Of those, the release with the most bugs is another one | **39 (28%)** | **76 (35%)** | **24 (21%)** |
| Followed to the next patch of both releases | 24 | 30 | 17 |
| The patch fixed a larger part on the share side | 10 | 12 | 7 |
| A larger part on the count side | 8 | 13 | 6 |
| Tied | 6 | 5 | 4 |
| Chance of a split this uneven by luck alone (sign test) | 0.81 | 1.00 | 1.00 |
| Share side: the component, against the same patch on everything else | 30 of 165 (18%) against 17% of its other bugs | 35 of 192 (18%) against 18% of its other bugs | 17 of 135 (13%) against 16% of its other bugs |
| Count side: the same | 36 of 401 (9%) against 7% of its other bugs | 75 of 604 (12%) against 7% of its other bugs | 20 of 351 (6%) against 7% of its other bugs |

## What this says, and what it does not

- The two methods often name different releases: between one in four and one in three of the components where anything stands out.
- The next patch does not settle which is right. Case by case the split is what luck would give.
- Inside the release the share named, the crowded component was fixed at about the same rate as everything else. The share says where a kind is crowded. It does not predict what a team will fix.
- A count side figure can be misleading for a release that is still being built: for FLINK Runtime / Network, 13 of the 14 bugs that affect 1.18.0 list 1.18.0 itself among the versions that fixed them, so "count 0 of 14" at the next patch means they were fixed before it, not that the count looked in the wrong place (read in Apache's public Jira on 9 December 2026).
- A bug that names several versions counts in each. The last column counts it once: the two still differ in about one case in five, and the follow up is still a toss up.

## The 39 cases at 50 bugs or more

| Project | Component | Most bugs | More than its share | Next patch fixed |
| --- | --- | --- | --- | --- |
| CAMEL | camel-smb | 4.21.0: 4 | 4.10.0: 3 of its 51 | no released next patch on both sides |
| CAMEL | camel-ftp | 4.23.0: 8 | 4.18.5: 5 of its 53 | no released next patch on both sides |
| CAMEL | camel-jdbc | 4.23.0: 4 | 4.18.5: 3 of its 53 | no released next patch on both sides |
| FLINK | Connectors / Pulsar | 1.16.0: 5 | 1.15.3: 4 of its 75 | share 0 of 4, count 0 of 5 |
| FLINK | Connectors / JDBC | 1.18.1: 5 | 1.16.0: 4 of its 120 | no released next patch on both sides |
| FLINK | Deployment / Kubernetes | 1.17.0: 8 | 1.16.2: 4 of its 77 | share 1 of 4, count 3 of 8 |
| FLINK | Runtime / Network | 1.18.0: 14 | 1.16.1: 8 of its 163 | share 6 of 8, count 0 of 14 |
| FLINK | Runtime / REST | 1.17.0: 15 | 1.20.5: 5 of its 58 | share 3 of 5, count 4 of 15 |
| FLINK | Test Infrastructure | 1.17.0: 11 | 1.20.0: 11 of its 254 | share 0 of 11, count 0 of 11 |
| FLINK | Runtime / Configuration | 1.19.0: 8 | 1.20.5: 4 of its 58 | share 1 of 4, count 0 of 8 |
| FLINK | Runtime / Task | 2.3.0: 10 | 1.20.5: 4 of its 58 | share 1 of 4, count 2 of 10 |
| FLINK | Connectors / Common | 1.18.0: 5 | 2.0-preview: 4 of its 56 | no released next patch on both sides |
| FLINK | API / Python | 2.3.0: 23 | 2.0.1: 7 of its 53 | share 2 of 7, count 10 of 23 |
| FLINK | Build System / Azure Pipelines | 1.18.0: 3 | 2.1.0: 3 of its 175 | share 0 of 3, count 1 of 3 |
| FLINK | API / Type Serialization System | 1.20.0: 3 | 2.2.1: 3 of its 124 | share 1 of 3, count 0 of 3 |
| FLINK | Runtime / Metrics | 1.17.0: 10 | 2.3.1: 4 of its 51 | no released next patch on both sides |
| IMPALA | Catalog | Impala 4.3.0: 16 | Impala 4.2.0: 13 of its 55 | no released next patch on both sides |
| KAFKA | connect | 3.6.0: 20 | 3.4.0: 18 of its 63 | share 7 of 18, count 2 of 20 |
| KAFKA | core | 4.0.0: 12 | 3.3.2: 11 of its 61 | no released next patch on both sides |
| KAFKA | kraft | 3.9.0: 13 | 3.4.0: 10 of its 63 | share 2 of 10, count 1 of 13 |
| KAFKA | system tests | 3.7.0: 10 | 3.8.0: 9 of its 130 | share 0 of 9, count 0 of 10 |
| KAFKA | group-coordinator | 4.0.0: 16 | 4.2.0: 14 of its 89 | share 2 of 14, count 1 of 16 |
| OFBIZ | ecommerce | Upcoming Branch: 10 | 24.09.08: 6 of its 83 | no released next patch on both sides |
| OFBIZ | framework/service | Upcoming Branch: 15 | 24.09.08: 11 of its 83 | no released next patch on both sides |
| SPARK | Spark Core | 4.0.0: 129 | 3.2.1: 16 of its 53 | share 0 of 16, count 3 of 129 |
| SPARK | Kubernetes | 3.4.0: 11 | 3.2.0: 7 of its 66 | share 0 of 7, count 4 of 11 |
| SPARK | YARN | 3.5.0: 6 | 3.2.4: 3 of its 65 | no released next patch on both sides |
| SPARK | Input/Output | 3.5.0: 5 | 3.5.1: 5 of its 193 | share 0 of 5, count 0 of 5 |
| SPARK | Deploy | 4.0.0: 4 | 3.3.2: 3 of its 177 | share 0 of 3, count 3 of 4 |
| SPARK | Tests | 4.0.0: 62 | 3.3.4: 4 of its 53 | no released next patch on both sides |
| SPARK | Build | 4.0.0: 27 | 3.5.3: 5 of its 104 | share 3 of 5, count 0 of 27 |
| SPARK | MLlib | 3.4.1: 3 | 3.5.2: 3 of its 88 | share 0 of 3, count 1 of 3 |
| SPARK | Spark Docker | 3.4.0: 4 | 3.5.1: 4 of its 193 | share 0 of 4, count 0 of 4 |
| SPARK | ML | 5.0.0: 9 | 3.5.2: 3 of its 88 | no released next patch on both sides |
| SPARK | Optimizer | 4.0.0: 13 | 3.5.8: 4 of its 85 | share 0 of 4, count 0 of 13 |
| SPARK | Web UI | 4.0.0: 15 | 3.5.8: 5 of its 85 | share 1 of 5, count 0 of 15 |
| SPARK | Pandas API on Spark | 4.0.0: 31 | 4.1.1: 9 of its 165 | share 0 of 9, count 1 of 31 |
| SPARK | Structured Streaming | 4.0.0: 60 | 4.2.1: 17 of its 97 | no released next patch on both sides |
| SPARK | Project Infra | 4.0.0: 27 | 5.0.0: 20 of its 607 | no released next patch on both sides |

## Every project read

| Project | Bugs | Releases compared | Components above their fair share | Another release by count |
| --- | --- | --- | --- | --- |
| [AMBARI](https://issues.apache.org/jira/browse/AMBARI) | 382 | 0 | 0 | 0 |
| [AMQ](https://issues.apache.org/jira/browse/AMQ) | 180 | 0 | 0 | 0 |
| [ARTEMIS](https://issues.apache.org/jira/browse/ARTEMIS) | 826 | 0 | 0 | 0 |
| [ATLAS](https://issues.apache.org/jira/browse/ATLAS) | 332 | 0 | 0 | 0 |
| [AVRO](https://issues.apache.org/jira/browse/AVRO) | 290 | 1 | 0 | 0 |
| [CALCITE](https://issues.apache.org/jira/browse/CALCITE) | 1,422 | 9 | 4 | 0 |
| [CAMEL](https://issues.apache.org/jira/browse/CAMEL) | 3,592 | 9 | 26 | 3 |
| [CASSANDRA](https://issues.apache.org/jira/browse/CASSANDRA) | 1,942 | 0 | 0 | 0 |
| [CXF](https://issues.apache.org/jira/browse/CXF) | 271 | 0 | 0 | 0 |
| [DRILL](https://issues.apache.org/jira/browse/DRILL) | 79 | 0 | 0 | 0 |
| [FELIX](https://issues.apache.org/jira/browse/FELIX) | 131 | 0 | 0 | 0 |
| [FLINK](https://issues.apache.org/jira/browse/FLINK) | 4,231 | 28 | 38 | 13 |
| [GEODE](https://issues.apache.org/jira/browse/GEODE) | 18 | 0 | 0 | 0 |
| [GROOVY](https://issues.apache.org/jira/browse/GROOVY) | 977 | 1 | 0 | 0 |
| [HADOOP](https://issues.apache.org/jira/browse/HADOOP) | 369 | 3 | 2 | 0 |
| [HBASE](https://issues.apache.org/jira/browse/HBASE) | 1,128 | 4 | 3 | 0 |
| [HDDS](https://issues.apache.org/jira/browse/HDDS) | 2,424 | 4 | 5 | 0 |
| [HDFS](https://issues.apache.org/jira/browse/HDFS) | 483 | 3 | 2 | 0 |
| [HIVE](https://issues.apache.org/jira/browse/HIVE) | 1,194 | 4 | 0 | 0 |
| [HUDI](https://issues.apache.org/jira/browse/HUDI) | 1,337 | 0 | 0 | 0 |
| [IGNITE](https://issues.apache.org/jira/browse/IGNITE) | 3,441 | 3 | 14 | 0 |
| [IMPALA](https://issues.apache.org/jira/browse/IMPALA) | 1,830 | 5 | 2 | 1 |
| [IOTDB](https://issues.apache.org/jira/browse/IOTDB) | 494 | 0 | 0 | 0 |
| [JCR](https://issues.apache.org/jira/browse/JCR) | 39 | 0 | 0 | 0 |
| [JENA](https://issues.apache.org/jira/browse/JENA) | 8 | 0 | 0 | 0 |
| [KAFKA](https://issues.apache.org/jira/browse/KAFKA) | 2,304 | 15 | 16 | 5 |
| [KARAF](https://issues.apache.org/jira/browse/KARAF) | 79 | 0 | 0 | 0 |
| [KUDU](https://issues.apache.org/jira/browse/KUDU) | 187 | 1 | 0 | 0 |
| [KYLIN](https://issues.apache.org/jira/browse/KYLIN) | 463 | 1 | 0 | 0 |
| [LOG4J2](https://issues.apache.org/jira/browse/LOG4J2) | 35 | 0 | 0 | 0 |
| [MAPREDUCE](https://issues.apache.org/jira/browse/MAPREDUCE) | 76 | 0 | 0 | 0 |
| [MNG](https://issues.apache.org/jira/browse/MNG) | 415 | 0 | 0 | 0 |
| [NIFI](https://issues.apache.org/jira/browse/NIFI) | 1,556 | 2 | 0 | 0 |
| [OAK](https://issues.apache.org/jira/browse/OAK) | 606 | 0 | 0 | 0 |
| [OFBIZ](https://issues.apache.org/jira/browse/OFBIZ) | 519 | 3 | 2 | 2 |
| [OOZIE](https://issues.apache.org/jira/browse/OOZIE) | 11 | 0 | 0 | 0 |
| [ORC](https://issues.apache.org/jira/browse/ORC) | 196 | 0 | 0 | 0 |
| [PARQUET](https://issues.apache.org/jira/browse/PARQUET) | 71 | 0 | 0 | 0 |
| [PHOENIX](https://issues.apache.org/jira/browse/PHOENIX) | 428 | 1 | 0 | 0 |
| [PROTON](https://issues.apache.org/jira/browse/PROTON) | 164 | 0 | 0 | 0 |
| [QPID](https://issues.apache.org/jira/browse/QPID) | 69 | 0 | 0 | 0 |
| [RANGER](https://issues.apache.org/jira/browse/RANGER) | 812 | 3 | 1 | 0 |
| [SLING](https://issues.apache.org/jira/browse/SLING) | 412 | 0 | 0 | 0 |
| [SOLR](https://issues.apache.org/jira/browse/SOLR) | 732 | 1 | 0 | 0 |
| [SPARK](https://issues.apache.org/jira/browse/SPARK) | 4,261 | 35 | 23 | 15 |
| [STORM](https://issues.apache.org/jira/browse/STORM) | 35 | 0 | 0 | 0 |
| [TEZ](https://issues.apache.org/jira/browse/TEZ) | 87 | 0 | 0 | 0 |
| [THRIFT](https://issues.apache.org/jira/browse/THRIFT) | 569 | 0 | 0 | 0 |
| [TIKA](https://issues.apache.org/jira/browse/TIKA) | 255 | 0 | 0 | 0 |
| [TOMEE](https://issues.apache.org/jira/browse/TOMEE) | 141 | 0 | 0 | 0 |
| [UIMA](https://issues.apache.org/jira/browse/UIMA) | 2 | 0 | 0 | 0 |
| [WICKET](https://issues.apache.org/jira/browse/WICKET) | 81 | 0 | 0 | 0 |
| [WW](https://issues.apache.org/jira/browse/WW) | 210 | 0 | 0 | 0 |
| [YARN](https://issues.apache.org/jira/browse/YARN) | 326 | 2 | 1 | 0 |
| [ZEPPELIN](https://issues.apache.org/jira/browse/ZEPPELIN) | 293 | 0 | 0 | 0 |
| [ZOOKEEPER](https://issues.apache.org/jira/browse/ZOOKEEPER) | 254 | 0 | 0 | 0 |

The scripts are in the app's source: tools/trackers-fetch.mjs reads, tools/trackers.ts counts.

## The starter project, release by release

| Release | All its tickets | Login loop tickets | Share |
| --- | --- | --- | --- |
| 5.1 | 212 | 20 (the most) | 9% |
| 5.2 | 64 | 19 | 30% (4.1 times as often as in the other releases) |

## The same tickets, three ways

| What reads the 424 starter tickets | What the lead sees |
| --- | --- |
| A count chart, or Jira's two dimensional gadget (counts of release by kind) | 5.1 tops every kind, login loop 20 against 19. It points at 5.1 |
| A pivot with percentages of each release's own tickets | 5.2 login loop, 30% against 7%. It points at 5.2, on clean data |
| Fair Count | 5.2 login loop, 4.1 times, range 2.4 to 7.0, the only cell above its fair share |
