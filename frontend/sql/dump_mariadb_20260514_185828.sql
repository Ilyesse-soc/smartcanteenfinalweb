-- MariaDB dump 10.19-11.3.2-MariaDB, for debian-linux-gnu (x86_64)
--
-- Host: localhost    Database: smartcanteen
-- ------------------------------------------------------
-- Server version	11.3.2-MariaDB-1:11.3.2+maria~ubu2204

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `audit_logs`
--

DROP TABLE IF EXISTS `audit_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `audit_logs` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `actor_id` bigint(20) unsigned DEFAULT NULL,
  `target_user_id` bigint(20) unsigned DEFAULT NULL,
  `action` varchar(100) NOT NULL,
  `payload` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`payload`)),
  `ip_address` varchar(45) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_audit_logs_actor_id` (`actor_id`),
  KEY `idx_audit_logs_target` (`target_user_id`),
  KEY `idx_audit_logs_created_at` (`created_at`),
  CONSTRAINT `fk_audit_logs_actor` FOREIGN KEY (`actor_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_audit_logs_target` FOREIGN KEY (`target_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=10 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `audit_logs`
--

LOCK TABLES `audit_logs` WRITE;
/*!40000 ALTER TABLE `audit_logs` DISABLE KEYS */;
INSERT INTO `audit_logs` VALUES
(1,1,NULL,'user_login','null','172.19.0.1','2026-05-14 15:31:43'),
(2,1,NULL,'user_login','null','172.19.0.6','2026-05-14 15:32:02'),
(3,1,NULL,'user_login','null','172.19.0.6','2026-05-14 15:32:23'),
(4,1,NULL,'user_login','null','172.19.0.1','2026-05-14 15:43:52'),
(5,1,NULL,'user_login','null','172.19.0.1','2026-05-14 15:44:09'),
(6,1,NULL,'user_login','null','172.19.0.1','2026-05-14 15:47:55'),
(7,1,NULL,'user_login','null','172.19.0.1','2026-05-14 15:49:10'),
(8,1,NULL,'user_login','null','172.19.0.1','2026-05-14 15:51:37'),
(9,1,NULL,'user_login','null','172.19.0.1','2026-05-14 15:52:32');
/*!40000 ALTER TABLE `audit_logs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `csv_imports`
--

DROP TABLE IF EXISTS `csv_imports`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `csv_imports` (
  `id` bigint(20) NOT NULL AUTO_INCREMENT,
  `imported_by_ulid` varchar(26) NOT NULL,
  `file_name` varchar(255) NOT NULL,
  `imported_at` datetime NOT NULL DEFAULT current_timestamp(),
  `row_count` int(11) NOT NULL,
  `selected_date` varchar(10) DEFAULT NULL,
  `cantine_id` int(11) DEFAULT NULL,
  `ai_payload` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`ai_payload`)),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `csv_imports`
--

LOCK TABLES `csv_imports` WRITE;
/*!40000 ALTER TABLE `csv_imports` DISABLE KEYS */;
/*!40000 ALTER TABLE `csv_imports` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `invitations`
--

DROP TABLE IF EXISTS `invitations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `invitations` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `ulid` char(26) NOT NULL,
  `email` varchar(255) NOT NULL,
  `role` enum('admin','predictor','reader') NOT NULL DEFAULT 'reader',
  `token_hash` varchar(255) NOT NULL,
  `invited_by` bigint(20) unsigned NOT NULL,
  `accepted_at` datetime DEFAULT NULL,
  `expires_at` datetime NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_invitations_ulid` (`ulid`),
  UNIQUE KEY `uq_invitations_token_hash` (`token_hash`),
  KEY `idx_invitations_email` (`email`),
  KEY `idx_invitations_expires_at` (`expires_at`),
  KEY `fk_invitations_invited_by` (`invited_by`),
  CONSTRAINT `fk_invitations_invited_by` FOREIGN KEY (`invited_by`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `invitations`
--

LOCK TABLES `invitations` WRITE;
/*!40000 ALTER TABLE `invitations` DISABLE KEYS */;
/*!40000 ALTER TABLE `invitations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `menus`
--

DROP TABLE IF EXISTS `menus`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `menus` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `ulid` varchar(26) NOT NULL,
  `date` date NOT NULL,
  `secteur` smallint(6) NOT NULL,
  `code_plat` varchar(20) NOT NULL,
  `nom_plat` varchar(255) NOT NULL,
  `entree` varchar(255) DEFAULT NULL,
  `dessert` varchar(255) DEFAULT NULL,
  `is_ferie` tinyint(1) NOT NULL DEFAULT 0,
  `is_vacances` tinyint(1) NOT NULL DEFAULT 0,
  `predicted_participation` float DEFAULT NULL,
  `predicted_waste` float DEFAULT NULL,
  `predicted_at` datetime DEFAULT NULL,
  `predicted_error` varchar(255) DEFAULT NULL,
  `planned_servings` smallint(6) DEFAULT NULL,
  `recipe_id` bigint(20) unsigned DEFAULT NULL,
  `created_by` bigint(20) unsigned NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_menus_date_secteur` (`date`,`secteur`),
  UNIQUE KEY `ulid` (`ulid`),
  KEY `recipe_id` (`recipe_id`),
  KEY `created_by` (`created_by`),
  CONSTRAINT `menus_ibfk_1` FOREIGN KEY (`recipe_id`) REFERENCES `recipes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `menus_ibfk_2` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `chk_menus_secteur` CHECK (`secteur` between 1 and 3)
) ENGINE=InnoDB AUTO_INCREMENT=52 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `menus`
--

LOCK TABLES `menus` WRITE;
/*!40000 ALTER TABLE `menus` DISABLE KEYS */;
INSERT INTO `menus` VALUES
(1,'01KRKJA8GV8Z5J40WXZK8TT38D','2026-05-04',1,'VBF','Bœuf bourguignon','Carottes râpées','Yaourt nature',0,0,0.922022,0.177308,'2026-05-14 15:44:09',NULL,120,1,1,'2026-05-14 15:40:10','2026-05-14 15:44:09'),
(2,'01KRKJA8GWX99MHJ69ENN61WMW','2026-05-04',2,'VBF','Steak haché sauce tomate','Salade verte','Compote de pommes',0,0,0.921813,0.174389,'2026-05-14 15:44:10',NULL,80,2,1,'2026-05-14 15:40:10','2026-05-14 15:44:10'),
(3,'01KRKJA8GXT9TEQ75D41FJ6XDS','2026-05-04',3,'VPF','Rôti de porc aux herbes','Taboulé','Fromage blanc',0,0,0.921617,0.130847,'2026-05-14 15:44:10',NULL,60,3,1,'2026-05-14 15:40:10','2026-05-14 15:44:10'),
(4,'01KRKJA8GY4RCMDW228M1QHNYA','2026-05-05',1,'VBF','Steak haché sauce tomate','Salade verte','Compote de pommes',0,0,0.922937,0.180601,'2026-05-14 15:44:11',NULL,120,2,1,'2026-05-14 15:40:10','2026-05-14 15:44:11'),
(5,'01KRKJA8GZ8FREFQXXFP25FSB0','2026-05-05',2,'VPF','Rôti de porc aux herbes','Taboulé','Fromage blanc',0,0,0.922505,0.151398,'2026-05-14 15:44:11',NULL,80,3,1,'2026-05-14 15:40:10','2026-05-14 15:44:11'),
(6,'01KRKJA8H09DHQB6PS2ADZVPDN','2026-05-05',3,'PLC','Poulet rôti','Soupe de légumes','Salade de fruits',0,0,0.922287,0.224563,'2026-05-14 15:44:11',NULL,60,4,1,'2026-05-14 15:40:10','2026-05-14 15:44:11'),
(7,'01KRKJA8H17ND9A8BP1EJB3VG8','2026-05-06',1,'VPF','Rôti de porc aux herbes','Taboulé','Fromage blanc',0,0,0.548755,0.10911,'2026-05-14 15:44:12',NULL,120,3,1,'2026-05-14 15:40:10','2026-05-14 15:44:12'),
(8,'01KRKJA8H210DA10ZZSVSQTGKZ','2026-05-06',2,'PLC','Poulet rôti','Soupe de légumes','Salade de fruits',0,0,0.549652,0.143316,'2026-05-14 15:44:12',NULL,80,4,1,'2026-05-14 15:40:10','2026-05-14 15:44:12'),
(9,'01KRKJA8H3DFMEF40CYSNSHPNY','2026-05-06',3,'PLC','Blanquette de dinde','Salade verte','Yaourt nature',0,0,0.549337,0.15747,'2026-05-14 15:44:13',NULL,60,5,1,'2026-05-14 15:40:10','2026-05-14 15:44:13'),
(10,'01KRKJA8H43SP4A78CR061NXCP','2026-05-07',1,'PLC','Poulet rôti','Soupe de légumes','Salade de fruits',0,0,0.9217,0.157145,'2026-05-14 15:44:13',NULL,120,4,1,'2026-05-14 15:40:10','2026-05-14 15:44:13'),
(11,'01KRKJA8H5XE0AZBKKAQWETSWQ','2026-05-07',2,'PLC','Blanquette de dinde','Salade verte','Yaourt nature',0,0,0.921913,0.16345,'2026-05-14 15:44:13',NULL,80,5,1,'2026-05-14 15:40:10','2026-05-14 15:44:13'),
(12,'01KRKJA8H6JSW86QH72PAR7DSE','2026-05-07',3,'FLS','Filet de saumon grillé','Salade de tomates','Compote de pommes',0,0,0.921636,0.139974,'2026-05-14 15:44:14',NULL,60,6,1,'2026-05-14 15:40:10','2026-05-14 15:44:14'),
(13,'01KRKJA8H7MPPRC1K1GSP4TPH8','2026-05-11',1,'PLC','Blanquette de dinde','Salade verte','Yaourt nature',0,0,0.923502,0.152918,'2026-05-14 15:44:14',NULL,120,5,1,'2026-05-14 15:40:10','2026-05-14 15:44:14'),
(14,'01KRKJA8H8H2739V2AEFMTH9P9','2026-05-11',2,'FLS','Filet de saumon grillé','Salade de tomates','Compote de pommes',0,0,0.923117,0.129119,'2026-05-14 15:44:15',NULL,80,6,1,'2026-05-14 15:40:10','2026-05-14 15:44:15'),
(15,'01KRKJA8H9PWPD35RSGW25HJ9B','2026-05-11',3,'BBC','Dos de cabillaud citron','Carottes râpées','Fromage blanc',0,0,0.922628,0.128995,'2026-05-14 15:44:15',NULL,60,7,1,'2026-05-14 15:40:10','2026-05-14 15:44:15'),
(16,'01KRKJA8HAZYM2NCS0SJYG1RRP','2026-05-12',1,'FLS','Filet de saumon grillé','Salade de tomates','Compote de pommes',0,0,0.922077,0.141033,'2026-05-14 15:44:16',NULL,120,6,1,'2026-05-14 15:40:10','2026-05-14 15:44:16'),
(17,'01KRKJA8HBD19ZMYZNFM5T1E67','2026-05-12',2,'BBC','Dos de cabillaud citron','Carottes râpées','Fromage blanc',0,0,0.922068,0.141008,'2026-05-14 15:44:16',NULL,80,7,1,'2026-05-14 15:40:10','2026-05-14 15:44:16'),
(18,'01KRKJA8HC31WD75CTFFMABRJ5','2026-05-12',3,'AB','Lentilles vertes bio','Taboulé','Tarte aux pommes',0,0,0.921083,0.187131,'2026-05-14 15:44:16',NULL,60,8,1,'2026-05-14 15:40:10','2026-05-14 15:44:16'),
(19,'01KRKJA8HDHACCGZVCPHK3STXH','2026-05-13',1,'BBC','Dos de cabillaud citron','Carottes râpées','Fromage blanc',0,0,0.549069,0.150167,'2026-05-14 15:44:17',NULL,120,7,1,'2026-05-14 15:40:10','2026-05-14 15:44:17'),
(20,'01KRKJA8HEQTT71NQVZPTKG6QN','2026-05-13',2,'AB','Lentilles vertes bio','Taboulé','Tarte aux pommes',0,0,0.54902,0.210512,'2026-05-14 15:44:17',NULL,80,8,1,'2026-05-14 15:40:10','2026-05-14 15:44:17'),
(21,'01KRKJA8HFTQMASY4XC19GTY9G','2026-05-13',3,'EBR','Omelette aux légumes','Soupe de légumes','Salade de fruits',0,0,0.548879,0.155063,'2026-05-14 15:44:18',NULL,60,9,1,'2026-05-14 15:40:10','2026-05-14 15:44:18'),
(22,'01KRKJA8HGD2ERTAT0P11GPTJ1','2026-05-15',1,'AB','Lentilles vertes bio','Taboulé','Tarte aux pommes',0,0,0.922239,0.196196,'2026-05-14 15:44:19',NULL,120,8,1,'2026-05-14 15:40:10','2026-05-14 15:44:19'),
(23,'01KRKJA8HH3N5RGEFVEY8TMPM4','2026-05-15',2,'EBR','Omelette aux légumes','Soupe de légumes','Salade de fruits',0,0,0.921906,0.160017,'2026-05-14 15:44:19',NULL,80,9,1,'2026-05-14 15:40:10','2026-05-14 15:44:19'),
(24,'01KRKJA8HJ0ZBJ3C5TK799V0HW','2026-05-15',3,'VBF','Bœuf bourguignon','Carottes râpées','Yaourt nature',0,0,0.921232,0.210831,'2026-05-14 15:44:20',NULL,60,1,1,'2026-05-14 15:40:10','2026-05-14 15:44:20'),
(25,'01KRKJA8HK6NZZE8Y1Y9S3VQJM','2026-05-18',1,'EBR','Omelette aux légumes','Soupe de légumes','Salade de fruits',0,0,0.921592,0.128548,'2026-05-14 15:44:20',NULL,120,9,1,'2026-05-14 15:40:10','2026-05-14 15:44:20'),
(26,'01KRKJA8HMPJE81M0VJRMCRF1D','2026-05-18',2,'VBF','Bœuf bourguignon','Carottes râpées','Yaourt nature',0,0,0.920914,0.183929,'2026-05-14 15:44:21',NULL,80,1,1,'2026-05-14 15:40:10','2026-05-14 15:44:21'),
(27,'01KRKJA8HNAAD57RN86FNV37JX','2026-05-18',3,'VBF','Steak haché sauce tomate','Salade verte','Compote de pommes',0,0,0.920443,0.185947,'2026-05-14 15:44:21',NULL,60,2,1,'2026-05-14 15:40:10','2026-05-14 15:44:21'),
(28,'01KRKJA8HPX7KXJDMMHG0NYJY9','2026-05-19',1,'VBF','Bœuf bourguignon','Carottes râpées','Yaourt nature',0,0,0.920821,0.213384,'2026-05-14 15:44:22',NULL,120,1,1,'2026-05-14 15:40:10','2026-05-14 15:44:22'),
(29,'01KRKJA8HQ9ZXDM434GPF1FNRT','2026-05-19',2,'VBF','Steak haché sauce tomate','Salade verte','Compote de pommes',0,0,0.921009,0.215189,'2026-05-14 15:44:22',NULL,80,2,1,'2026-05-14 15:40:10','2026-05-14 15:44:22'),
(30,'01KRKJA8HR6Q0VD19QB2VBNJWH','2026-05-19',3,'VPF','Rôti de porc aux herbes','Taboulé','Fromage blanc',0,0,0.920341,0.0685597,'2026-05-14 15:44:23',NULL,60,3,1,'2026-05-14 15:40:10','2026-05-14 15:44:23'),
(31,'01KRKJA8HS88RZTB4625Z3VZAX','2026-05-20',1,'VBF','Steak haché sauce tomate','Salade verte','Compote de pommes',0,0,0.551602,0.256686,'2026-05-14 15:44:23',NULL,120,2,1,'2026-05-14 15:40:10','2026-05-14 15:44:23'),
(32,'01KRKJA8HTE7YZ5G3QWE6PPHVT','2026-05-20',2,'VPF','Rôti de porc aux herbes','Taboulé','Fromage blanc',0,0,0.553494,0.0670625,'2026-05-14 15:44:24',NULL,80,3,1,'2026-05-14 15:40:10','2026-05-14 15:44:24'),
(33,'01KRKJA8HVWHTJTPQJB4P2ASA8','2026-05-20',3,'PLC','Poulet rôti','Soupe de légumes','Salade de fruits',0,0,0.552228,0.148084,'2026-05-14 15:44:24',NULL,60,4,1,'2026-05-14 15:40:10','2026-05-14 15:44:24'),
(34,'01KRKJA8HW2EKKA03V30JBTFNF','2026-05-21',1,'VPF','Rôti de porc aux herbes','Taboulé','Fromage blanc',0,0,0.919629,0.0714979,'2026-05-14 15:44:25',NULL,120,3,1,'2026-05-14 15:40:10','2026-05-14 15:44:25'),
(35,'01KRKJA8HXHA1WKZGJR5KZYMNR','2026-05-21',2,'PLC','Poulet rôti','Soupe de légumes','Salade de fruits',0,0,0.919196,0.164598,'2026-05-14 15:44:25',NULL,80,4,1,'2026-05-14 15:40:10','2026-05-14 15:44:25'),
(36,'01KRKJA8HY9MC4WYR4W0EM496K','2026-05-21',3,'PLC','Blanquette de dinde','Salade verte','Yaourt nature',0,0,0.919734,0.176208,'2026-05-14 15:44:25',NULL,60,5,1,'2026-05-14 15:40:10','2026-05-14 15:44:25'),
(37,'01KRKJA8HZW1FS7AAABKD6SG27','2026-05-22',1,'PLC','Poulet rôti','Soupe de légumes','Salade de fruits',0,0,0.922574,0.182222,'2026-05-14 15:44:26',NULL,120,4,1,'2026-05-14 15:40:10','2026-05-14 15:44:26'),
(38,'01KRKJA8J0AESE4YX912RAV1C4','2026-05-22',2,'PLC','Blanquette de dinde','Salade verte','Yaourt nature',0,0,0.922383,0.186926,'2026-05-14 15:44:26',NULL,80,5,1,'2026-05-14 15:40:10','2026-05-14 15:44:26'),
(39,'01KRKJA8J1CZB598FS8EKV8M62','2026-05-22',3,'FLS','Filet de saumon grillé','Salade de tomates','Compote de pommes',0,0,0.922351,0.136917,'2026-05-14 15:44:27',NULL,60,6,1,'2026-05-14 15:40:10','2026-05-14 15:44:27'),
(40,'01KRKJA8J2ZA9WTKY5VGV5P4GP','2026-05-26',1,'PLC','Blanquette de dinde','Salade verte','Yaourt nature',0,0,0.922879,0.165222,'2026-05-14 15:44:27',NULL,120,5,1,'2026-05-14 15:40:10','2026-05-14 15:44:27'),
(41,'01KRKJA8J3J15PJKVEYTXQC5Q3','2026-05-26',2,'FLS','Filet de saumon grillé','Salade de tomates','Compote de pommes',0,0,0.922955,0.136295,'2026-05-14 15:44:28',NULL,80,6,1,'2026-05-14 15:40:10','2026-05-14 15:44:28'),
(42,'01KRKJA8J4YHKRPPJCKYB7942D','2026-05-26',3,'BBC','Dos de cabillaud citron','Carottes râpées','Fromage blanc',0,0,0.922703,0.135806,'2026-05-14 15:44:28',NULL,60,7,1,'2026-05-14 15:40:10','2026-05-14 15:44:28'),
(43,'01KRKJA8J5D172QMETEZ09QB9W','2026-05-27',1,'FLS','Filet de saumon grillé','Salade de tomates','Compote de pommes',0,0,0.548366,0.142801,'2026-05-14 15:44:28',NULL,120,6,1,'2026-05-14 15:40:10','2026-05-14 15:44:28'),
(44,'01KRKJA8J6C0WBYQ0696SCNB6S','2026-05-27',2,'BBC','Dos de cabillaud citron','Carottes râpées','Fromage blanc',0,0,0.549804,0.143028,'2026-05-14 15:44:29',NULL,80,7,1,'2026-05-14 15:40:10','2026-05-14 15:44:29'),
(45,'01KRKJA8J70G5S9PQ2Y5R8BK8N','2026-05-27',3,'AB','Lentilles vertes bio','Taboulé','Tarte aux pommes',0,0,0.548876,0.187213,'2026-05-14 15:44:29',NULL,60,8,1,'2026-05-14 15:40:10','2026-05-14 15:44:29'),
(46,'01KRKJA8J8TP6Y2QH1DNXB2C2S','2026-05-28',1,'BBC','Dos de cabillaud citron','Carottes râpées','Fromage blanc',0,0,0.923814,0.139796,'2026-05-14 15:44:30',NULL,120,7,1,'2026-05-14 15:40:10','2026-05-14 15:44:30'),
(47,'01KRKJA8J9MYFQJYBJYCY6D256','2026-05-28',2,'AB','Lentilles vertes bio','Taboulé','Tarte aux pommes',0,0,0.92303,0.180144,'2026-05-14 15:44:30',NULL,80,8,1,'2026-05-14 15:40:10','2026-05-14 15:44:30'),
(48,'01KRKJA8JAVXHD4WSZH71062ND','2026-05-28',3,'EBR','Omelette aux légumes','Soupe de légumes','Salade de fruits',0,0,0.922977,0.140944,'2026-05-14 15:44:31',NULL,60,9,1,'2026-05-14 15:40:10','2026-05-14 15:44:31'),
(49,'01KRKJA8JBRHJ4EZXGT2MM8935','2026-05-29',1,'AB','Lentilles vertes bio','Taboulé','Tarte aux pommes',0,0,0.922162,0.171688,'2026-05-14 15:44:31',NULL,120,8,1,'2026-05-14 15:40:10','2026-05-14 15:44:31'),
(50,'01KRKJA8JC5H1R1AGGYSBQYWMX','2026-05-29',2,'EBR','Omelette aux légumes','Soupe de légumes','Salade de fruits',0,0,0.921767,0.143384,'2026-05-14 15:44:31',NULL,80,9,1,'2026-05-14 15:40:10','2026-05-14 15:44:31'),
(51,'01KRKJA8JDE7H0X50TEPFZF5PW','2026-05-29',3,'VBF','Bœuf bourguignon','Carottes râpées','Yaourt nature',0,0,0.921222,0.211486,'2026-05-14 15:44:32',NULL,60,1,1,'2026-05-14 15:40:10','2026-05-14 15:44:32');
/*!40000 ALTER TABLE `menus` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `products`
--

DROP TABLE IF EXISTS `products`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `products` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `ulid` char(26) NOT NULL,
  `name` varchar(255) NOT NULL,
  `unit` varchar(32) NOT NULL,
  `current_stock` decimal(10,2) NOT NULL DEFAULT 0.00,
  `warning_threshold` decimal(10,2) NOT NULL DEFAULT 0.00,
  `critical_threshold` decimal(10,2) NOT NULL DEFAULT 0.00,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_products_ulid` (`ulid`),
  UNIQUE KEY `uq_products_name` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=20 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `products`
--

LOCK TABLES `products` WRITE;
/*!40000 ALTER TABLE `products` DISABLE KEYS */;
INSERT INTO `products` VALUES
(1,'01KRKHXTF1G8HYYTMPB5RKGF56','Poutet','kg',20.00,10.00,1.00,1,'2026-05-14 15:33:17','2026-05-14 15:33:17'),
(2,'01KRKJA8G0EMH9ZZD1QDNXJ2YG','Bœuf haché','kg',80.00,15.00,5.00,1,'2026-05-14 15:40:10','2026-05-14 15:40:10'),
(3,'01KRKJA8G1JQ4Z31YWKB74ZWVS','Filet de bœuf','kg',40.00,10.00,3.00,1,'2026-05-14 15:40:10','2026-05-14 15:40:10'),
(4,'01KRKJA8G210W7N9AEM7TKY8EM','Côte de porc','kg',60.00,12.00,4.00,1,'2026-05-14 15:40:10','2026-05-14 15:40:10'),
(5,'01KRKJA8G3QK0M6RY3G1BE1MJ6','Filet de poulet','kg',90.00,20.00,7.00,1,'2026-05-14 15:40:10','2026-05-14 15:40:10'),
(6,'01KRKJA8G47TRJ0SAQ23371CD4','Escalope de dinde','kg',50.00,12.00,4.00,1,'2026-05-14 15:40:10','2026-05-14 15:40:10'),
(7,'01KRKJA8G56MNQ0WNH6FZKS6V5','Filet de saumon','kg',30.00,8.00,3.00,1,'2026-05-14 15:40:10','2026-05-14 15:40:10'),
(8,'01KRKJA8G626QXRWQKVEXNC2GT','Dos de cabillaud','kg',25.00,8.00,3.00,1,'2026-05-14 15:40:10','2026-05-14 15:40:10'),
(9,'01KRKJA8G7C5G7064GJ9PFJV4Z','Pommes de terre','kg',200.00,40.00,15.00,1,'2026-05-14 15:40:10','2026-05-14 15:40:10'),
(10,'01KRKJA8G8ZY7S73GQ6HXXB6TJ','Pâtes sèches','kg',100.00,20.00,8.00,1,'2026-05-14 15:40:10','2026-05-14 15:40:10'),
(11,'01KRKJA8G97DDTVKRES44CBPTN','Riz blanc','kg',100.00,20.00,8.00,1,'2026-05-14 15:40:10','2026-05-14 15:40:10'),
(12,'01KRKJA8GATTRCK574XW181PY3','Carottes','kg',120.00,25.00,10.00,1,'2026-05-14 15:40:10','2026-05-14 15:40:10'),
(13,'01KRKJA8GB00CEPMD5VS06MCWH','Lentilles vertes bio','kg',60.00,15.00,5.00,1,'2026-05-14 15:40:10','2026-05-14 15:40:10'),
(14,'01KRKJA8GCKZP5Y6HR9V99W8GW','Haricots verts','kg',80.00,18.00,6.00,1,'2026-05-14 15:40:10','2026-05-14 15:40:10'),
(15,'01KRKJA8GDC7FNM0G3DDDKYRJ9','Tomates','kg',70.00,15.00,5.00,1,'2026-05-14 15:40:10','2026-05-14 15:40:10'),
(16,'01KRKJA8GEWADZAJEMXZF3337T','Laitue feuille chêne','pièce',150.00,30.00,10.00,1,'2026-05-14 15:40:10','2026-05-14 15:40:10'),
(17,'01KRKJA8GFE5JRVBNB0E189YVV','Œufs','unité',500.00,100.00,40.00,1,'2026-05-14 15:40:10','2026-05-14 15:40:10'),
(18,'01KRKJA8GGGD51BRNGWWPNGN2X','Yaourt nature','unité',200.00,50.00,20.00,1,'2026-05-14 15:40:10','2026-05-14 15:40:10'),
(19,'01KRKJA8GHRDQS8JV094MBC6ZY','Compote de pommes','kg',80.00,20.00,8.00,1,'2026-05-14 15:40:10','2026-05-14 15:40:10');
/*!40000 ALTER TABLE `products` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `recipe_items`
--

DROP TABLE IF EXISTS `recipe_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `recipe_items` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `recipe_id` bigint(20) unsigned NOT NULL,
  `product_id` bigint(20) unsigned NOT NULL,
  `quantity_per_serving` decimal(10,4) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_recipe_items_recipe_product` (`recipe_id`,`product_id`),
  KEY `idx_recipe_items_product_id` (`product_id`),
  CONSTRAINT `fk_recipe_items_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_recipe_items_recipe` FOREIGN KEY (`recipe_id`) REFERENCES `recipes` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=28 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `recipe_items`
--

LOCK TABLES `recipe_items` WRITE;
/*!40000 ALTER TABLE `recipe_items` DISABLE KEYS */;
INSERT INTO `recipe_items` VALUES
(1,1,2,0.1800,'2026-05-14 15:40:10'),
(2,1,12,0.0800,'2026-05-14 15:40:10'),
(3,1,9,0.1500,'2026-05-14 15:40:10'),
(4,2,2,0.1500,'2026-05-14 15:40:10'),
(5,2,15,0.1000,'2026-05-14 15:40:10'),
(6,2,10,0.1200,'2026-05-14 15:40:10'),
(7,3,4,0.1800,'2026-05-14 15:40:10'),
(8,3,9,0.1500,'2026-05-14 15:40:10'),
(9,3,12,0.0800,'2026-05-14 15:40:10'),
(10,4,5,0.1800,'2026-05-14 15:40:10'),
(11,4,11,0.1000,'2026-05-14 15:40:10'),
(12,4,12,0.0600,'2026-05-14 15:40:10'),
(13,5,6,0.1800,'2026-05-14 15:40:10'),
(14,5,11,0.1000,'2026-05-14 15:40:10'),
(15,5,12,0.0800,'2026-05-14 15:40:10'),
(16,6,7,0.1500,'2026-05-14 15:40:10'),
(17,6,11,0.1000,'2026-05-14 15:40:10'),
(18,6,14,0.0800,'2026-05-14 15:40:10'),
(19,7,8,0.1500,'2026-05-14 15:40:10'),
(20,7,9,0.1500,'2026-05-14 15:40:10'),
(21,7,14,0.0800,'2026-05-14 15:40:10'),
(22,8,13,0.1200,'2026-05-14 15:40:10'),
(23,8,12,0.0800,'2026-05-14 15:40:10'),
(24,8,17,1.0000,'2026-05-14 15:40:10'),
(25,9,17,3.0000,'2026-05-14 15:40:10'),
(26,9,15,0.0800,'2026-05-14 15:40:10'),
(27,9,16,1.0000,'2026-05-14 15:40:10');
/*!40000 ALTER TABLE `recipe_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `recipes`
--

DROP TABLE IF EXISTS `recipes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `recipes` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `ulid` char(26) NOT NULL,
  `slug` varchar(255) NOT NULL,
  `name` varchar(255) NOT NULL,
  `code_plat` varchar(20) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_recipes_ulid` (`ulid`),
  UNIQUE KEY `uq_recipes_slug` (`slug`)
) ENGINE=InnoDB AUTO_INCREMENT=10 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `recipes`
--

LOCK TABLES `recipes` WRITE;
/*!40000 ALTER TABLE `recipes` DISABLE KEYS */;
INSERT INTO `recipes` VALUES
(1,'01KRKJA8GJYSA2V022KSZ4NWTX','boeuf-bourguignon','Bœuf bourguignon','VBF','2026-05-14 15:40:10','2026-05-14 15:40:10'),
(2,'01KRKJA8GK4P570902A9RTVD0T','steak-hache-tomate','Steak haché sauce tomate','VBF','2026-05-14 15:40:10','2026-05-14 15:40:10'),
(3,'01KRKJA8GMTBV5CQG08RPCG5DN','roti-porc-herbes','Rôti de porc aux herbes','VPF','2026-05-14 15:40:10','2026-05-14 15:40:10'),
(4,'01KRKJA8GN13EAAMEPRT4KB939','poulet-roti','Poulet rôti','PLC','2026-05-14 15:40:10','2026-05-14 15:40:10'),
(5,'01KRKJA8GP7A1RBE7YNHAF8GMR','blanquette-dinde','Blanquette de dinde','PLC','2026-05-14 15:40:10','2026-05-14 15:40:10'),
(6,'01KRKJA8GQ3XZZV63HC54BQKRQ','filet-saumon-grille','Filet de saumon grillé','FLS','2026-05-14 15:40:10','2026-05-14 15:40:10'),
(7,'01KRKJA8GRQ8Z4TYF8F5NKRYB8','dos-cabillaud-citron','Dos de cabillaud citron','BBC','2026-05-14 15:40:10','2026-05-14 15:40:10'),
(8,'01KRKJA8GS79YTFWAJHEGQEA5G','lentilles-vertes-bio','Lentilles vertes bio','AB','2026-05-14 15:40:10','2026-05-14 15:40:10'),
(9,'01KRKJA8GTBDQ9XBT257SSD088','omelette-legumes','Omelette aux légumes','EBR','2026-05-14 15:40:10','2026-05-14 15:40:10');
/*!40000 ALTER TABLE `recipes` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `refresh_tokens`
--

DROP TABLE IF EXISTS `refresh_tokens`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `refresh_tokens` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `token_hash` varchar(255) NOT NULL,
  `expires_at` datetime NOT NULL,
  `revoked` tinyint(1) NOT NULL DEFAULT 0,
  `user_agent` text DEFAULT NULL,
  `ip_address` varchar(45) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_refresh_tokens_hash` (`token_hash`),
  KEY `idx_refresh_tokens_user_id` (`user_id`),
  CONSTRAINT `fk_refresh_tokens_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=28 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `refresh_tokens`
--

LOCK TABLES `refresh_tokens` WRITE;
/*!40000 ALTER TABLE `refresh_tokens` DISABLE KEYS */;
INSERT INTO `refresh_tokens` VALUES
(1,1,'fc9ecf85769b04b2874d5adf6e20f01aaba0c2ee2915978ab0a18cce2bec80f3','2026-06-13 15:31:43',0,'curl/8.20.0','172.19.0.1','2026-05-14 15:31:43'),
(2,1,'f5307a61b3488cce6acaa4b719b7b0de58363f0e78c4df02937145e3e68fa821','2026-06-13 15:32:02',1,'node','172.19.0.6','2026-05-14 15:32:02'),
(3,1,'f5c1783a3904dbf91c693fbabe5263ee4da42d57c632968bfcf0d80810943d8c','2026-06-13 15:32:23',1,'node','172.19.0.6','2026-05-14 15:32:23'),
(4,1,'205a93c76cc4fc803473d1ea99e996a81f93daf634b9a9dab5b1bb5810e05a3f','2026-06-13 15:40:30',1,'node','172.19.0.6','2026-05-14 15:40:30'),
(5,1,'dd6d479fc0cdf4c9b64096f86946f74360b711f79cc1135ee164581224efbb12','2026-06-13 15:40:32',1,'node','172.19.0.6','2026-05-14 15:40:32'),
(6,1,'e313b97e33f596d8c3b1bfde968ccf98e75672425547ed8ee1533670fba56eff','2026-06-13 15:43:52',0,'curl/8.20.0','172.19.0.1','2026-05-14 15:43:52'),
(7,1,'f40c3b116a7e3da7ea24d58e85c256cd90de88adaf1470a18133d2edfbbf8887','2026-06-13 15:44:09',0,'curl/8.20.0','172.19.0.1','2026-05-14 15:44:09'),
(8,1,'ceade6060c5f107cb54ef72e938747423c9733f398ffc104127906ef11267aeb','2026-06-13 15:47:55',0,'curl/8.20.0','172.19.0.1','2026-05-14 15:47:55'),
(9,1,'8dd80fca064e518643d61d1afe3ad2e7f85fe7315dc215c27f29003eb8f62db3','2026-06-13 15:48:07',1,'node','172.19.0.6','2026-05-14 15:48:07'),
(10,1,'185538e875f11d9de3ebf4310a9182501a509e58e8911166e63d9fd9129ba19b','2026-06-13 15:49:10',0,'curl/8.20.0','172.19.0.1','2026-05-14 15:49:10'),
(11,1,'ae9146517ec5fa112c7cb4ad30b1d9ef938b8ef86b43bef2ca349976e2dcf76a','2026-06-13 15:51:37',0,'curl/8.20.0','172.19.0.1','2026-05-14 15:51:37'),
(12,1,'4d0140813e70fcf4fe92826bc002821bbf165b213cb5af370ff03e4652e69e75','2026-06-13 15:52:32',0,'curl/8.20.0','172.19.0.1','2026-05-14 15:52:32'),
(13,1,'65d7f972433f68d5d78c4510406cbce04f252f519505cb60f45236aaa470db51','2026-06-13 15:52:40',1,'node','172.19.0.6','2026-05-14 15:52:40'),
(14,1,'0f1492305ae35e919b4ee40cd6b6cbc49bb34d5be0f059c36f6b410b5a061bd9','2026-06-13 15:56:01',1,'node','172.19.0.6','2026-05-14 15:56:01'),
(15,1,'fc0708e06f0c829cc3902e4e1bc8642a6ff7fc4a5d3c3b0f0bbc94e854883d4b','2026-06-13 15:57:44',1,'node','172.19.0.6','2026-05-14 15:57:44'),
(16,1,'9934bfdcc8d39ff97606ebd72bdad719966bc4f0c7cf05e2ee872d649e91e1dd','2026-06-13 15:58:39',1,'node','172.19.0.6','2026-05-14 15:58:39'),
(17,1,'f7edd07b3ec01ff9df5aaac47698b7444044e99cc37c38bdce5810354818b67c','2026-06-13 16:04:07',1,'node','172.19.0.6','2026-05-14 16:04:07'),
(18,1,'2e228178f02158e82439ee93904df8a0f33bb7aca472f95f767a5cacd9710139','2026-06-13 16:13:13',1,'node','172.19.0.6','2026-05-14 16:13:13'),
(19,1,'4ca087d26645a269e79dad0c491723e64b15018fabfdd22db582693a3034d64f','2026-06-13 16:13:29',0,'node','172.19.0.6','2026-05-14 16:13:29'),
(20,1,'d27addf71cb64656429f11764844f288b681ce83097cfd0dcd91e7116915abf1','2026-06-13 16:18:43',1,'node','172.19.0.6','2026-05-14 16:18:43'),
(21,1,'a83a18fb53a7782ee34776c7dedfa78fcb6bb9cfd92320bfb1da343e24e51545','2026-06-13 16:34:05',1,'node','172.19.0.6','2026-05-14 16:34:05'),
(22,1,'e18555d0c1d301cf8dd3574d03c53a23b75ffaedde0aada4870550af02bb8010','2026-06-13 16:34:06',1,'node','172.19.0.6','2026-05-14 16:34:06'),
(23,1,'018a0a013646be380f45682c18dae32172f1787df8c8c9791e1bec60da84f3ad','2026-06-13 16:34:59',1,'node','172.19.0.6','2026-05-14 16:34:59'),
(24,1,'de0d459a10c12dabadc254cf1810986e2b0846192ace251e3ea5677217668985','2026-06-13 16:46:51',1,'node','172.19.0.6','2026-05-14 16:46:51'),
(25,1,'b1e82b79ca05b6bfb8b5bbcf9b764af2759ed24552def1a04060350ff5d58b85','2026-06-13 16:47:47',1,'node','172.19.0.6','2026-05-14 16:47:47'),
(26,1,'bb688e39d98eec4756d6a09b60a2620b429bf9b4424d35ba3c242ccf9c158247','2026-06-13 16:56:08',1,'node','172.19.0.6','2026-05-14 16:56:08'),
(27,1,'3a2cf48435fa365eb0f556170d69696a8a741a3d4cfb531339dd826f687fe169','2026-06-13 16:56:12',0,'node','172.19.0.6','2026-05-14 16:56:12');
/*!40000 ALTER TABLE `refresh_tokens` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `users` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `ulid` char(26) NOT NULL,
  `email` varchar(255) NOT NULL,
  `full_name` varchar(255) NOT NULL,
  `hashed_password` varchar(255) DEFAULT NULL,
  `role` enum('admin','predictor','reader') NOT NULL DEFAULT 'reader',
  `status` enum('active','pending','suspended') NOT NULL DEFAULT 'pending',
  `avatar_color` varchar(7) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `last_login_at` datetime DEFAULT NULL,
  `must_change_password` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_ulid` (`ulid`),
  UNIQUE KEY `uq_users_email` (`email`),
  KEY `idx_users_status` (`status`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES
(1,'01J6KP7Q3ZXYW0ARCDHBF9TNEG','admin@company.com','Super Admin','$2b$12$58X5BDXUoK.7vduiShqMpeg4xTaA/2uAstQSqcSxos/Pn7uGJr6c6','admin','active','#22C55E','2026-05-14 15:24:48','2026-05-14 15:52:32','2026-05-14 15:52:32',0);
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping routines for database 'smartcanteen'
--
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-05-14 16:58:28
