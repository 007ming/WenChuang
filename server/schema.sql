CREATE DATABASE IF NOT EXISTS wenchuang DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE wenchuang;

CREATE TABLE IF NOT EXISTS T_User (
  openid VARCHAR(64) PRIMARY KEY,
  nickname VARCHAR(64) NOT NULL DEFAULT '纹创用户',
  avatarUrl VARCHAR(512) DEFAULT '',
  points INT NOT NULL DEFAULT 0,
  createTime DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS T_Pattern (
  id VARCHAR(32) PRIMARY KEY,
  name VARCHAR(64) NOT NULL,
  category VARCHAR(32) NOT NULL,
  imageUrl VARCHAR(512) NOT NULL,
  dynasty VARCHAR(32) DEFAULT '',
  culturalMeaning TEXT,
  styleTag JSON NULL,
  INDEX idx_pattern_category(category)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS T_Design (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  ownerId VARCHAR(64) NOT NULL,
  clientId VARCHAR(64) NOT NULL,
  name VARCHAR(128) NOT NULL,
  compositionData JSON NOT NULL,
  colorScheme VARCHAR(32) NOT NULL,
  product VARCHAR(32) NOT NULL,
  imageUrl VARCHAR(512) DEFAULT '',
  previewUrl VARCHAR(512) DEFAULT '',
  createTime DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updateTime DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_design_user FOREIGN KEY (ownerId) REFERENCES T_User(openid) ON DELETE CASCADE,
  UNIQUE KEY uq_design_client(ownerId,clientId),
  INDEX idx_design_owner_created(ownerId, createTime)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS T_Challenge (
  id VARCHAR(32) PRIMARY KEY,
  title VARCHAR(128) NOT NULL,
  description TEXT,
  joinCount INT NOT NULL DEFAULT 0,
  isHot TINYINT NOT NULL DEFAULT 0
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS T_ChallengeJoin (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  challengeId VARCHAR(32) NOT NULL,
  openid VARCHAR(64) NOT NULL,
  createTime DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_challenge_user(challengeId, openid),
  CONSTRAINT fk_join_challenge FOREIGN KEY (challengeId) REFERENCES T_Challenge(id) ON DELETE CASCADE,
  CONSTRAINT fk_join_user FOREIGN KEY (openid) REFERENCES T_User(openid) ON DELETE CASCADE
) ENGINE=InnoDB;

INSERT IGNORE INTO T_Pattern(id,name,category,imageUrl,dynasty,culturalMeaning,styleTag) VALUES
('p1','团窠宝花','植物纹','/images/patterns/flower.png','唐代','寓意繁盛、圆满与吉祥',JSON_ARRAY('唐代','织锦','吉祥')),
('p2','祥云纹','自然纹','/images/patterns/cloud.png','传统纹样','寓意祥瑞与顺遂',JSON_ARRAY('祥云','吉祥')),
('p3','回纹','几何纹','/images/patterns/meander.png','传统纹样','寓意绵延不断',JSON_ARRAY('几何','连续纹样')),
('p4','盘长纹','几何纹','/images/patterns/chi.png','传统纹样','寓意长久与圆满',JSON_ARRAY('编结','吉祥'));
INSERT IGNORE INTO T_Challenge(id,title,description,joinCount,isHot) VALUES
('c1','传统纹样新搭配','使用一种传统纹样完成现代文创搭配',1284,1),
('c2','一纹一故事','为纹样搭配文化寓意说明',865,0);
